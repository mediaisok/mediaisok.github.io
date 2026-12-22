import JSZip from 'jszip';
import heic2any from 'heic2any';
import type { MediaOutput } from '../../types/tools';
import {
  canvasToBlob,
  encodeFramesToGifBlob,
  finalizeProcessedFrames,
  formatBytes,
  loadImageFromFile,
  loadMediaFrames,
  stripExt,
  type MediaFrame
} from '../mediaUtils';

export interface FilterSettings {
  brightness: number;
  contrast: number;
  saturate: number;
  grayscale: number;
  sepia: number;
  invert: number;
  hueRotate: number;
  blur: number;
  vignette: boolean;
}

export async function applyEffects(
  file: File,
  s: FilterSettings,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, frames } = await loadMediaFrames(file);
  const filterStr = [
    `brightness(${s.brightness}%)`,
    `contrast(${s.contrast}%)`,
    `saturate(${s.saturate}%)`,
    `grayscale(${s.grayscale}%)`,
    `sepia(${s.sepia}%)`,
    `invert(${s.invert}%)`,
    `hue-rotate(${s.hueRotate}deg)`,
    s.blur > 0 ? `blur(${s.blur}px)` : ''
  ]
    .filter(Boolean)
    .join(' ');

  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = f.canvas.width;
    c.height = f.canvas.height;
    const ctx = c.getContext('2d')!;
    ctx.filter = filterStr;
    ctx.drawImage(f.canvas, 0, 0);
    ctx.filter = 'none';

    if (s.vignette) {
      const grad = ctx.createRadialGradient(
        c.width / 2,
        c.height / 2,
        Math.min(c.width, c.height) * 0.25,
        c.width / 2,
        c.height / 2,
        Math.max(c.width, c.height) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.65)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'effects', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export interface CensorRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

export async function applyCensor(
  file: File,
  regions: CensorRegion[],
  style: 'pixelate' | 'blur' | 'blackout',
  strength: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (regions.length === 0) throw new Error('Draw at least one region on the preview to censor.');
  const { isAnimated, frames } = await loadMediaFrames(file);

  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = f.canvas.width;
    c.height = f.canvas.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(f.canvas, 0, 0);

    for (const r of regions) {
      const rx = Math.round(r.x * c.width);
      const ry = Math.round(r.y * c.height);
      const rw = Math.max(4, Math.round(r.w * c.width));
      const rh = Math.max(4, Math.round(r.h * c.height));

      if (style === 'blackout') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(rx, ry, rw, rh);
      } else if (style === 'blur') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        ctx.filter = `blur(${Math.max(4, strength)}px)`;
        ctx.drawImage(f.canvas, 0, 0);
        ctx.restore();
      } else {
        const block = Math.max(4, strength);
        const tiny = document.createElement('canvas');
        tiny.width = Math.max(1, Math.floor(rw / block));
        tiny.height = Math.max(1, Math.floor(rh / block));
        tiny.getContext('2d')!.drawImage(f.canvas, rx, ry, rw, rh, 0, 0, tiny.width, tiny.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tiny, 0, 0, tiny.width, tiny.height, rx, ry, rw, rh);
        ctx.imageSmoothingEnabled = true;
      }
    }
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'censored', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function applyRoundOrReflection(
  file: File,
  mode: 'round' | 'reflection',
  radiusPx: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, frames } = await loadMediaFrames(file);

  const outFrames: MediaFrame[] = frames.map((f) => {
    const w = f.canvas.width;
    const h = f.canvas.height;
    const c = document.createElement('canvas');

    if (mode === 'round') {
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      const r = Math.min(radiusPx, w / 2, h / 2);
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, r);
      ctx.clip();
      ctx.drawImage(f.canvas, 0, 0);
    } else {
      const reflH = Math.round(h * 0.35);
      c.width = w;
      c.height = h + reflH;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(f.canvas, 0, 0);
      ctx.save();
      ctx.translate(0, h * 2);
      ctx.scale(1, -1);
      ctx.drawImage(f.canvas, 0, 0);
      ctx.restore();
      const grad = ctx.createLinearGradient(0, h, 0, h + reflH);
      grad.addColorStop(0, 'rgba(255,255,255,0.45)');
      grad.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h, w, reflH);
    }

    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), mode, file.size, {
    transparent: mode === 'round',
    onProgress
  });
  return { ...res, previewType: 'image' };
}

export async function removeSolidBackground(
  file: File,
  targetHex: string,
  tolerance: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, frames } = await loadMediaFrames(file);
  const clean = targetHex.replace('#', '');
  const tr = parseInt(clean.slice(0, 2), 16) || 255;
  const tg = parseInt(clean.slice(2, 4), 16) || 255;
  const tb = parseInt(clean.slice(4, 6), 16) || 255;

  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = f.canvas.width;
    c.height = f.canvas.height;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(f.canvas, 0, 0);
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - tr, d[i + 1] - tg, d[i + 2] - tb);
      if (dist <= tolerance * 2.55) {
        d[i + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'nobg', file.size, {
    transparent: true,
    onProgress
  });
  return { ...res, previewType: 'image' };
}

export async function removeBackgroundAi(
  file: File,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  onProgress?.(5);
  const { removeBackground } = await import('@imgly/background-removal');
  const resultBlob = await removeBackground(file, {
    progress: (_key: string, current: number, total: number) => {
      if (total > 0) {
        onProgress?.(Math.min(95, Math.max(10, Math.round((current / total) * 90))));
      }
    }
  });
  onProgress?.(100);
  return {
    blob: resultBlob,
    filename: `${stripExt(file.name)}_ai_nobg.png`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(resultBlob),
    previewType: 'image',
    summary: `Removed background using local AI model (${formatBytes(file.size)} -> ${formatBytes(resultBlob.size)}).`
  };
}

export async function applyImageOverlayBatch(
  files: File[],
  overlayFile: File,
  position: 'center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left',
  scalePct: number,
  opacity: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 1) {
    return applyImageOverlay(files[0], overlayFile, position, scalePct, opacity, onProgress);
  }
  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    const res = await applyImageOverlay(files[i], overlayFile, position, scalePct, opacity);
    if (res.blob && res.filename) {
      zip.file(res.filename, res.blob);
      if (i < 16 && res.previewUrl) gallery.push({ url: res.previewUrl, label: res.filename });
    }
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: 'watermarked_batch.zip',
    gallery,
    summary: `Applied watermark to ${files.length} files (${formatBytes(zipBlob.size)} ZIP).`
  };
}

export async function applyImageOverlay(
  file: File,
  overlayFile: File,
  position: 'center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left',
  scalePct: number,
  opacity: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const [{ isAnimated, frames }, overlayImg] = await Promise.all([
    loadMediaFrames(file),
    loadImageFromFile(overlayFile)
  ]);

  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = f.canvas.width;
    c.height = f.canvas.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(f.canvas, 0, 0);

    const ow = (c.width * scalePct) / 100;
    const oh = (overlayImg.naturalHeight / overlayImg.naturalWidth) * ow;
    const pad = Math.round(c.width * 0.03);
    let x = (c.width - ow) / 2;
    let y = (c.height - oh) / 2;
    if (position === 'top-left') { x = pad; y = pad; }
    else if (position === 'top-right') { x = c.width - ow - pad; y = pad; }
    else if (position === 'bottom-left') { x = pad; y = c.height - oh - pad; }
    else if (position === 'bottom-right') { x = c.width - ow - pad; y = c.height - oh - pad; }

    ctx.globalAlpha = opacity;
    ctx.drawImage(overlayImg, x, y, ow, oh);
    ctx.globalAlpha = 1;
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'overlay', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function applyPixelOrHalftone(
  file: File,
  mode: 'pixel' | 'halftone',
  cellSize: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, frames } = await loadMediaFrames(file);
  const step = Math.max(3, cellSize);

  const outFrames: MediaFrame[] = frames.map((f) => {
    const w = f.canvas.width;
    const h = f.canvas.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    if (mode === 'pixel') {
      const tiny = document.createElement('canvas');
      tiny.width = Math.max(1, Math.floor(w / step));
      tiny.height = Math.max(1, Math.floor(h / step));
      tiny.getContext('2d')!.drawImage(f.canvas, 0, 0, tiny.width, tiny.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, tiny.width, tiny.height, 0, 0, w, h);
    } else {
      const srcCtx = f.canvas.getContext('2d', { willReadFrequently: true })!;
      const data = srcCtx.getImageData(0, 0, w, h).data;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#18181b';

      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const idx = (y * w + x) * 4;
          const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
          const r = (1 - lum) * (step * 0.52);
          if (r > 0.4) {
            ctx.beginPath();
            ctx.arc(x + step / 2, y + step / 2, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), mode, file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function addTextOrWhiteCaption(
  file: File,
  mode: 'overlay' | 'white-caption',
  text: string,
  fontSize: number,
  color: string,
  position: 'top' | 'center' | 'bottom',
  strokeOutline: boolean,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, frames } = await loadMediaFrames(file);

  const outFrames: MediaFrame[] = frames.map((f) => {
    const w = f.canvas.width;
    const h = f.canvas.height;
    const c = document.createElement('canvas');

    if (mode === 'white-caption') {
      const padX = Math.round(w * 0.06);
      const probeCtx = c.getContext('2d')!;
      probeCtx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
      const words = text.split(/\s+/);
      const lines: string[] = [];
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (probeCtx.measureText(test).width > w - padX * 2 && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);

      const bannerH = Math.max(fontSize * 2, lines.length * (fontSize * 1.35) + 28);
      c.width = w;
      c.height = h + bannerH;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, bannerH);
      ctx.fillStyle = '#111827';
      ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const startY = bannerH / 2 - ((lines.length - 1) * fontSize * 1.35) / 2;
      lines.forEach((l, i) => ctx.fillText(l, w / 2, startY + i * fontSize * 1.35));
      ctx.drawImage(f.canvas, 0, bannerH);
    } else {
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(f.canvas, 0, 0);
      ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y = position === 'top' ? fontSize + 18 : position === 'center' ? h / 2 : h - fontSize - 18;
      if (strokeOutline) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(3, fontSize * 0.12);
        ctx.lineJoin = 'round';
        ctx.strokeText(text, w / 2, y);
      }
      ctx.fillStyle = color;
      ctx.fillText(text, w / 2, y);
    }

    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), mode === 'white-caption' ? 'caption' : 'text', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function compressStaticImage(
  file: File,
  format: 'image/jpeg' | 'image/webp' | 'image/png',
  quality: number
): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  if (format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(img, 0, 0);
  const blob = await canvasToBlob(c, format, quality);
  const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
  const saved = Math.round((1 - blob.size / file.size) * 100);
  return {
    blob,
    filename: `${stripExt(file.name)}_compressed.${ext}`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `${formatBytes(file.size)} -> ${formatBytes(blob.size)} (${saved >= 0 ? `${saved}% smaller` : 're-encoded'}).`
  };
}

export async function compressImagesBatch(
  files: File[],
  format: 'image/jpeg' | 'image/webp' | 'image/png',
  quality: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 1) {
    onProgress?.(100);
    return compressStaticImage(files[0], format, quality);
  }
  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  let totalOrig = 0;
  let totalOut = 0;
  for (let i = 0; i < files.length; i++) {
    const res = await compressStaticImage(files[i], format, quality);
    totalOrig += files[i].size;
    if (res.blob && res.filename) {
      totalOut += res.blob.size;
      zip.file(res.filename, res.blob);
      if (i < 16 && res.previewUrl) gallery.push({ url: res.previewUrl, label: res.filename });
    }
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  const saved = Math.round((1 - totalOut / Math.max(1, totalOrig)) * 100);
  return {
    blob: zipBlob,
    filename: 'compressed_images.zip',
    originalSize: totalOrig,
    gallery,
    summary: `Compressed ${files.length} images (${formatBytes(totalOrig)} -> ${formatBytes(totalOut)}, ${saved >= 0 ? `${saved}% smaller` : 're-encoded'}).`
  };
}

export async function compressToTargetKb(
  file: File,
  targetKb: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const targetBytes = Math.max(5, targetKb) * 1024;
  const img = await loadImageFromFile(file);
  let scale = 1;
  let bestBlob: Blob | null = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    const c = document.createElement('canvas');
    c.width = Math.max(32, Math.round(img.naturalWidth * scale));
    c.height = Math.max(32, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);

    let lo = 0.08;
    let hi = 0.95;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2;
      const b = await canvasToBlob(c, 'image/jpeg', mid);
      if (b.size <= targetBytes) {
        bestBlob = b;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    onProgress?.(Math.round(((attempt + 1) / 10) * 90));
    if (bestBlob && bestBlob.size <= targetBytes) break;
    scale *= 0.8;
  }

  if (!bestBlob) {
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * 0.3);
    c.height = Math.round(img.naturalHeight * 0.3);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    bestBlob = await canvasToBlob(c, 'image/jpeg', 0.3);
  }
  onProgress?.(100);

  return {
    blob: bestBlob,
    filename: `${stripExt(file.name)}_${targetKb}kb.jpg`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(bestBlob),
    previewType: 'image',
    summary: `Compressed to ${formatBytes(bestBlob.size)} (target: ${targetKb} KB, original: ${formatBytes(file.size)}).`
  };
}

export async function optimizeSvg(file: File): Promise<MediaOutput> {
  const raw = await file.text();
  const minified = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
    .replace(/\s+(inkscape|sodipodi|xmlns:inkscape|xmlns:sodipodi):?[a-zA-Z0-9_-]*="[^"]*"/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const blob = new Blob([minified], { type: 'image/svg+xml' });
  const saved = Math.round((1 - blob.size / file.size) * 100);
  return {
    blob,
    filename: `${stripExt(file.name)}.min.svg`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    previewText: minified,
    summary: `Minified SVG: ${formatBytes(file.size)} -> ${formatBytes(blob.size)} (${saved}% smaller).`
  };
}

export async function convertImagesBatch(
  files: File[],
  targetFormat: 'jpg' | 'png' | 'webp' | 'gif' | 'bmp',
  quality: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const convertOne = async (file: File): Promise<{ blob: Blob; name: string }> => {
    const img = await loadImageFromFile(file);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    if (targetFormat === 'jpg' || targetFormat === 'bmp') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(img, 0, 0);

    let blob: Blob;
    if (targetFormat === 'gif') {
      blob = encodeFramesToGifBlob([{ canvas: c, delay: 100 }]);
    } else if (targetFormat === 'bmp') {
      blob = canvasToBmpBlob(c);
    } else {
      const mime = targetFormat === 'jpg' ? 'image/jpeg' : `image/${targetFormat}`;
      blob = await canvasToBlob(c, mime, quality);
    }
    return { blob, name: `${stripExt(file.name)}.${targetFormat}` };
  };

  if (files.length === 1) {
    const res = await convertOne(files[0]);
    onProgress?.(100);
    return {
      blob: res.blob,
      filename: res.name,
      originalSize: files[0].size,
      previewUrl: URL.createObjectURL(res.blob),
      previewType: 'image',
      summary: `Converted to ${targetFormat.toUpperCase()} (${formatBytes(res.blob.size)}).`
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < files.length; i++) {
    const res = await convertOne(files[i]);
    zip.file(res.name, res.blob);
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `converted_${targetFormat}.zip`,
    summary: `Converted ${files.length} images to ${targetFormat.toUpperCase()} (ZIP archive).`
  };
}

function canvasToBmpBlob(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);

  view.setUint16(0, 0x4d42, true);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  for (let y = 0; y < height; y++) {
    const dstRow = 54 + (height - 1 - y) * rowSize;
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      const di = dstRow + x * 3;
      view.setUint8(di, data[si + 2]);
      view.setUint8(di + 1, data[si + 1]);
      view.setUint8(di + 2, data[si]);
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

export async function convertHeicFiles(
  files: File[],
  target: 'image/jpeg' | 'image/png' | 'image/gif',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const ext = target === 'image/jpeg' ? 'jpg' : target === 'image/png' ? 'png' : 'gif';
  if (files.length === 1) {
    const converted = await heic2any({ blob: files[0], toType: target, quality: 0.9 });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    onProgress?.(100);
    return {
      blob,
      filename: `${stripExt(files[0].name)}.${ext}`,
      originalSize: files[0].size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Converted HEIC to ${ext.toUpperCase()} (${formatBytes(blob.size)}).`
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < files.length; i++) {
    const converted = await heic2any({ blob: files[i], toType: target, quality: 0.9 });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    zip.file(`${stripExt(files[i].name)}.${ext}`, blob);
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `heic_converted_${ext}.zip`,
    summary: `Converted ${files.length} HEIC files to ${ext.toUpperCase()}.`
  };
}

export async function convertSvgTool(
  file: File,
  target: 'png' | 'jpg' | 'webp' | 'svg',
  scale: number
): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  if (target === 'svg') {
    const dataUrl = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.readAsDataURL(file);
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${img.naturalWidth}" height="${img.naturalHeight}" viewBox="0 0 ${img.naturalWidth} ${img.naturalHeight}"><image href="${dataUrl}" width="${img.naturalWidth}" height="${img.naturalHeight}" /></svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    return {
      blob,
      filename: `${stripExt(file.name)}.svg`,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Wrapped raster image into clean scalable SVG (${img.naturalWidth}x${img.naturalHeight}).`
    };
  }

  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const ctx = c.getContext('2d')!;
  if (target === 'jpg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const mime = target === 'jpg' ? 'image/jpeg' : `image/${target}`;
  const blob = await canvasToBlob(c, mime, 0.94);
  return {
    blob,
    filename: `${stripExt(file.name)}.${target}`,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Rendered SVG at ${scale}x (${c.width}x${c.height} px) as ${target.toUpperCase()}.`
  };
}

export async function generateFaviconBundle(file: File): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  const renderSquarePng = async (size: number): Promise<Uint8Array> => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const minDim = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - minDim) / 2;
    const sy = (img.naturalHeight - minDim) / 2;
    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
    const blob = await canvasToBlob(c, 'image/png');
    return new Uint8Array(await blob.arrayBuffer());
  };

  // Build valid multi-resolution ICO file (16, 32, 48 PNG entries)
  const icoSizes = [16, 32, 48];
  const pngBuffers = await Promise.all(icoSizes.map(renderSquarePng));
  const headerSize = 6 + icoSizes.length * 16;
  const totalSize = headerSize + pngBuffers.reduce((s, b) => s + b.byteLength, 0);
  const icoBuf = new ArrayBuffer(totalSize);
  const view = new DataView(icoBuf);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true); // ICO type
  view.setUint16(4, icoSizes.length, true);

  let offset = headerSize;
  const bytes = new Uint8Array(icoBuf);
  icoSizes.forEach((sz, idx) => {
    const entryOff = 6 + idx * 16;
    const png = pngBuffers[idx];
    view.setUint8(entryOff, sz);
    view.setUint8(entryOff + 1, sz);
    view.setUint8(entryOff + 2, 0);
    view.setUint8(entryOff + 3, 0);
    view.setUint16(entryOff + 4, 1, true);
    view.setUint16(entryOff + 6, 32, true);
    view.setUint32(entryOff + 8, png.byteLength, true);
    view.setUint32(entryOff + 12, offset, true);
    bytes.set(png, offset);
    offset += png.byteLength;
  });

  const zip = new JSZip();
  zip.file('favicon.ico', icoBuf);
  zip.file('favicon-16x16.png', pngBuffers[0]);
  zip.file('favicon-32x32.png', pngBuffers[1]);
  zip.file('apple-touch-icon.png', await renderSquarePng(180));
  zip.file('icon-192.png', await renderSquarePng(192));
  zip.file('icon-512.png', await renderSquarePng(512));

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const previewBlob = new Blob([pngBuffers[2] as unknown as BlobPart], { type: 'image/png' });
  return {
    blob: zipBlob,
    filename: 'favicons_bundle.zip',
    previewUrl: URL.createObjectURL(previewBlob),
    previewType: 'image',
    summary: 'Generated favicon.ico (16/32/48px) plus apple-touch-icon and 192/512px PWA PNGs.'
  };
}

export async function imageToArduinoBitmap(
  file: File,
  targetW: number,
  targetH: number,
  threshold: number,
  invert: boolean
): Promise<MediaOutput> {
  const { frames } = await loadMediaFrames(file);
  const baseName = stripExt(file.name).replace(/[^a-zA-Z0-9_]/g, '_') || 'bitmap';
  const chunks: string[] = [
    `// Generated by mediaisok. (${targetW}x${targetH}, ${frames.length} frame(s))`,
    `#include <pgmspace.h>`,
    ''
  ];

  frames.slice(0, 32).forEach((f, idx) => {
    const c = document.createElement('canvas');
    c.width = targetW;
    c.height = targetH;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(f.canvas, 0, 0, targetW, targetH);
    const data = ctx.getImageData(0, 0, targetW, targetH).data;

    const byteList: string[] = [];
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x += 8) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const px = x + bit;
          if (px < targetW) {
            const i = (y * targetW + px) * 4;
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const on = invert ? lum < threshold : lum >= threshold;
            if (on) byte |= 1 << (7 - bit);
          }
        }
        byteList.push(`0x${byte.toString(16).padStart(2, '0')}`);
      }
    }

    chunks.push(`const unsigned char ${baseName}_frame_${idx}[] PROGMEM = {`);
    for (let i = 0; i < byteList.length; i += 16) {
      chunks.push(`  ${byteList.slice(i, i + 16).join(', ')}${i + 16 < byteList.length ? ',' : ''}`);
    }
    chunks.push('};', '');
  });

  const code = chunks.join('\n');
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  return {
    blob,
    filename: `${baseName}_oled.h`,
    previewText: code,
    previewType: 'text',
    summary: `Generated C/C++ PROGMEM header (${targetW}x${targetH}, ${Math.min(frames.length, 32)} frame(s)).`
  };
}

export async function imageToDataUri(file: File): Promise<MediaOutput> {
  const dataUri = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('Failed to read file.'));
    r.readAsDataURL(file);
  });

  const out = [
    '=== Data URI ===',
    dataUri,
    '',
    '=== HTML <img> ===',
    `<img src="${dataUri}" alt="${file.name}" />`,
    '',
    '=== CSS background-image ===',
    `background-image: url('${dataUri}');`
  ].join('\n');

  return {
    blob: new Blob([dataUri], { type: 'text/plain' }),
    filename: `${stripExt(file.name)}_datauri.txt`,
    previewText: out,
    previewType: 'text',
    summary: `Encoded ${formatBytes(file.size)} into ${dataUri.length.toLocaleString()} Base64 characters.`
  };
}
