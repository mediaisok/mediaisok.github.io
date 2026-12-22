import JSZip from 'jszip';
import type { MediaOutput } from '../../types/tools';
import {
  canvasToBlob,
  decodeGifToFrames,
  encodeFramesToGifBlob,
  finalizeProcessedFrames,
  formatBytes,
  loadImageFromFile,
  loadMediaFrames,
  stripExt,
  type MediaFrame
} from '../mediaUtils';

export async function makeGifFromImages(
  files: File[],
  delayMs: number,
  targetWidth: number,
  loopCount: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload at least one image.');
  const imgs = await Promise.all(files.map(loadImageFromFile));
  const w = targetWidth > 0 ? targetWidth : imgs[0].naturalWidth;
  const h = Math.round((imgs[0].naturalHeight / imgs[0].naturalWidth) * w);

  const frames: MediaFrame[] = imgs.map((img) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return { canvas: c, delay: delayMs };
  });

  const blob = encodeFramesToGifBlob(frames, { repeat: loopCount, onProgress });
  return {
    blob,
    filename: 'animation.gif',
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Created animated GIF (${w}x${h}, ${frames.length} frames, ${delayMs}ms/frame).`
  };
}

export async function videoToGif(
  file: File,
  startSec: number,
  endSec: number,
  fps: number,
  width: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;

  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error('Could not load video metadata.'));
  });

  const start = Math.max(0, startSec);
  const end = Math.min(video.duration, endSec > start ? endSec : Math.min(video.duration, start + 5));
  const targetW = Math.min(width, video.videoWidth || width);
  const targetH = Math.round(((video.videoHeight || 360) / (video.videoWidth || 640)) * targetW);
  const step = 1 / Math.max(1, fps);
  const delayMs = Math.round(1000 / Math.max(1, fps));

  const frames: MediaFrame[] = [];
  const totalSteps = Math.max(1, Math.floor((end - start) / step));

  try {
    for (let i = 0; i <= totalSteps && i < 180; i++) {
      const t = Math.min(end, start + i * step);
      video.currentTime = t;
      await new Promise<void>((res) => {
        video.onseeked = () => res();
      });
      const c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      c.getContext('2d')!.drawImage(video, 0, 0, targetW, targetH);
      frames.push({ canvas: c, delay: delayMs });
      onProgress?.(Math.round((i / totalSteps) * 65));
    }
  } finally {
    URL.revokeObjectURL(url);
  }

  const blob = encodeFramesToGifBlob(frames, {
    maxColors: 192,
    onProgress: (p) => onProgress?.(65 + Math.round(p * 0.35))
  });

  return {
    blob,
    filename: `${stripExt(file.name)}.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Converted ${(end - start).toFixed(1)}s video to ${frames.length}-frame GIF (${targetW}x${targetH}, ${formatBytes(blob.size)}).`
  };
}

export async function gifToVideo(
  file: File,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { width, height, frames } = await decodeGifToFrames(file);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((res) => {
    recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start();
  for (let i = 0; i < frames.length; i++) {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(frames[i].canvas, 0, 0);
    onProgress?.(Math.round(((i + 1) / frames.length) * 95));
    await new Promise((r) => setTimeout(r, Math.max(25, frames[i].delay)));
  }
  recorder.stop();
  const blob = await done;
  onProgress?.(100);

  return {
    blob,
    filename: `${stripExt(file.name)}.webm`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'video',
    summary: `Converted ${frames.length}-frame GIF to WebM video (${formatBytes(file.size)} -> ${formatBytes(blob.size)}).`
  };
}

export async function analyzeGif(file: File): Promise<MediaOutput> {
  const { width, height, frames, rawDelays, disposals } = await decodeGifToFrames(file);
  const totalMs = rawDelays.reduce((a, b) => a + b, 0);
  const avgFps = totalMs > 0 ? ((frames.length / totalMs) * 1000).toFixed(2) : '0';

  const report = [
    `File:         ${file.name}`,
    `File Size:    ${formatBytes(file.size)} (${file.size.toLocaleString()} bytes)`,
    `Dimensions:   ${width} x ${height} px`,
    `Frame Count:  ${frames.length}`,
    `Total Length: ${(totalMs / 1000).toFixed(2)} s (${totalMs} ms)`,
    `Average FPS:  ${avgFps} fps`,
    '',
    'Per-Frame Breakdown:',
    ...frames.slice(0, 80).map(
      (_, i) => `  Frame ${String(i + 1).padStart(3, ' ')}: delay ${rawDelays[i]}ms | disposal ${disposals[i]}`
    ),
    frames.length > 80 ? `  ... and ${frames.length - 80} more frames` : ''
  ].join('\n');

  return {
    previewText: report,
    previewType: 'text',
    summary: `${width}x${height} px, ${frames.length} frames, ${(totalMs / 1000).toFixed(2)}s (${avgFps} FPS).`
  };
}

export async function combineGifs(
  files: File[],
  direction: 'horizontal' | 'vertical',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length < 2) throw new Error('Upload at least 2 GIF files to combine.');
  const decoded = await Promise.all(files.map(decodeGifToFrames));
  const maxFrames = Math.max(...decoded.map((d) => d.frames.length));

  const targetH = Math.min(...decoded.map((d) => d.height));
  const targetW = Math.min(...decoded.map((d) => d.width));

  const outFrames: MediaFrame[] = [];
  for (let f = 0; f < maxFrames; f++) {
    const c = document.createElement('canvas');
    if (direction === 'horizontal') {
      c.width = decoded.reduce((sum, d) => sum + Math.round((d.width / d.height) * targetH), 0);
      c.height = targetH;
      const ctx = c.getContext('2d')!;
      let x = 0;
      for (const d of decoded) {
        const frame = d.frames[f % d.frames.length];
        const dw = Math.round((d.width / d.height) * targetH);
        ctx.drawImage(frame.canvas, x, 0, dw, targetH);
        x += dw;
      }
    } else {
      c.width = targetW;
      c.height = decoded.reduce((sum, d) => sum + Math.round((d.height / d.width) * targetW), 0);
      const ctx = c.getContext('2d')!;
      let y = 0;
      for (const d of decoded) {
        const frame = d.frames[f % d.frames.length];
        const dh = Math.round((d.height / d.width) * targetW);
        ctx.drawImage(frame.canvas, 0, y, targetW, dh);
        y += dh;
      }
    }
    outFrames.push({ canvas: c, delay: decoded[0].frames[f % decoded[0].frames.length].delay });
  }

  const blob = encodeFramesToGifBlob(outFrames, { onProgress });
  return {
    blob,
    filename: 'combined.gif',
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Combined ${files.length} GIFs ${direction === 'horizontal' ? 'side-by-side' : 'vertically'} (${maxFrames} frames).`
  };
}

export async function resizeMedia(
  file: File,
  width: number,
  height: number,
  pixelArt: boolean,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, frames } = await loadMediaFrames(file);
  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(width));
    c.height = Math.max(1, Math.round(height));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = !pixelArt;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(f.canvas, 0, 0, c.width, c.height);
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'resized', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function resizeMediaBatch(
  files: File[],
  width: number,
  height: number,
  pixelArt: boolean,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 1) {
    return resizeMedia(files[0], width, height, pixelArt, onProgress);
  }
  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    const res = await resizeMedia(files[i], width, height, pixelArt);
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
    filename: `resized_${width}x${height}.zip`,
    gallery,
    summary: `Batch resized ${files.length} files to ${width}x${height} px (${formatBytes(zipBlob.size)} ZIP).`
  };
}

export async function cropMedia(
  file: File,
  marginsPct: { top: number; right: number; bottom: number; left: number },
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, width, height, frames } = await loadMediaFrames(file);
  const sx = Math.round((marginsPct.left / 100) * width);
  const sy = Math.round((marginsPct.top / 100) * height);
  const sw = Math.max(8, Math.round(width - sx - (marginsPct.right / 100) * width));
  const sh = Math.max(8, Math.round(height - sy - (marginsPct.bottom / 100) * height));

  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    c.getContext('2d')!.drawImage(f.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'cropped', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function rotateFlipMedia(
  file: File,
  angle: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { isAnimated, width, height, frames } = await loadMediaFrames(file);
  const swap = angle === 90 || angle === 270;
  const outW = swap ? height : width;
  const outH = swap ? width : height;

  const outFrames: MediaFrame[] = frames.map((f) => {
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d')!;
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(f.canvas, -width / 2, -height / 2);
    return { canvas: c, delay: f.delay };
  });

  const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'rotated', file.size, { onProgress });
  return { ...res, previewType: 'image' };
}

export async function cutGifDuration(
  file: File,
  startFrame: number,
  endFrame: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { frames } = await decodeGifToFrames(file);
  const s = Math.max(0, startFrame - 1);
  const e = Math.min(frames.length, endFrame > startFrame ? endFrame : frames.length);
  const sliced = frames.slice(s, e);
  if (sliced.length === 0) throw new Error('Invalid frame range.');

  const blob = encodeFramesToGifBlob(sliced, { onProgress });
  return {
    blob,
    filename: `${stripExt(file.name)}_cut.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Trimmed GIF to frames ${s + 1}..${e} (${sliced.length} of ${frames.length} frames).`
  };
}

export async function changeGifSpeed(
  file: File,
  speedMultiplier: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { frames } = await decodeGifToFrames(file);
  const adjusted = frames.map((f) => ({
    canvas: f.canvas,
    delay: Math.max(20, Math.round(f.delay / Math.max(0.1, speedMultiplier)))
  }));
  const blob = encodeFramesToGifBlob(adjusted, { onProgress });
  return {
    blob,
    filename: `${stripExt(file.name)}_${speedMultiplier}x.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Adjusted animation speed to ${speedMultiplier}x (${frames.length} frames).`
  };
}

export async function reverseOrBoomerangGif(
  file: File,
  boomerang: boolean,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { frames } = await decodeGifToFrames(file);
  const reversed = [...frames].reverse();
  const out = boomerang ? [...frames, ...reversed.slice(1, -1)] : reversed;
  const blob = encodeFramesToGifBlob(out, { onProgress });
  return {
    blob,
    filename: `${stripExt(file.name)}_${boomerang ? 'boomerang' : 'reversed'}.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `${boomerang ? 'Created boomerang loop' : 'Reversed GIF'} (${out.length} frames).`
  };
}

export async function loopOrExtendGif(
  file: File,
  loopCount: number,
  repeatCycles: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { frames } = await decodeGifToFrames(file);
  const cycles = Math.max(1, Math.min(10, repeatCycles));
  const out: MediaFrame[] = [];
  for (let i = 0; i < cycles; i++) out.push(...frames);

  const blob = encodeFramesToGifBlob(out, { repeat: loopCount, onProgress });
  return {
    blob,
    filename: `${stripExt(file.name)}_looped.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Updated GIF (${out.length} frames, loop count: ${loopCount === 0 ? 'infinite' : loopCount}).`
  };
}

export async function shuffleGifFrames(
  file: File,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { frames } = await decodeGifToFrames(file);
  const copy = [...frames];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const blob = encodeFramesToGifBlob(copy, { onProgress });
  return {
    blob,
    filename: `${stripExt(file.name)}_shuffled.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Randomized order of ${copy.length} frames.`
  };
}

export async function staticImageToAnimatedGif(
  file: File,
  motion: 'zoom' | 'pulse' | 'pan' | 'spin' | 'glitch',
  frameCount: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  const w = Math.min(600, img.naturalWidth);
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
  const count = Math.max(8, Math.min(40, frameCount));
  const frames: MediaFrame[] = [];

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const wave = Math.sin(t * Math.PI * 2);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    if (motion === 'zoom') {
      const s = 1 + 0.25 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2));
      ctx.translate(w / 2, h / 2);
      ctx.scale(s, s);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else if (motion === 'pulse') {
      const s = 1 + 0.12 * wave;
      ctx.translate(w / 2, h / 2);
      ctx.scale(s, s);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else if (motion === 'pan') {
      const dx = wave * (w * 0.08);
      ctx.drawImage(img, -w * 0.1 + dx, -h * 0.05, w * 1.2, h * 1.1);
    } else if (motion === 'spin') {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(t * Math.PI * 2);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      // Glitch
      ctx.drawImage(img, 0, 0, w, h);
      const slices = 4;
      for (let s = 0; s < slices; s++) {
        const sy = Math.floor(((i * 37 + s * 73) % 100) / 100 * h);
        const sh = Math.max(6, Math.floor(h * 0.06));
        const shift = Math.round(((s % 2 === 0 ? 1 : -1) * (w * 0.04) * Math.abs(wave)));
        ctx.drawImage(img, 0, (sy / h) * img.naturalHeight, img.naturalWidth, (sh / h) * img.naturalHeight, shift, sy, w, sh);
      }
    }
    ctx.restore();
    frames.push({ canvas: c, delay: 75 });
  }

  const blob = encodeFramesToGifBlob(frames, { onProgress });
  return {
    blob,
    filename: `${stripExt(file.name)}_${motion}.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Animated static photo with "${motion}" effect (${count} frames).`
  };
}

export async function optimizeGif(
  file: File,
  maxColors: number,
  dropEveryNth: number,
  scalePct: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { width, height, frames } = await decodeGifToFrames(file);
  const outW = Math.max(16, Math.round((width * scalePct) / 100));
  const outH = Math.max(16, Math.round((height * scalePct) / 100));

  const kept: MediaFrame[] = [];
  for (let i = 0; i < frames.length; i++) {
    if (dropEveryNth > 1 && i % dropEveryNth === dropEveryNth - 1) {
      // Add dropped frame's delay to the previous kept frame so timing stays identical
      if (kept.length > 0) kept[kept.length - 1].delay += frames[i].delay;
      continue;
    }
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    c.getContext('2d')!.drawImage(frames[i].canvas, 0, 0, outW, outH);
    kept.push({ canvas: c, delay: frames[i].delay });
  }

  const blob = encodeFramesToGifBlob(kept, { maxColors, onProgress });
  const savedPct = Math.round((1 - blob.size / file.size) * 100);
  return {
    blob,
    filename: `${stripExt(file.name)}_optimized.gif`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `${formatBytes(file.size)} -> ${formatBytes(blob.size)} (${savedPct >= 0 ? `${savedPct}% smaller` : 're-encoded'}, ${kept.length} frames, ${maxColors} colors).`
  };
}

export async function splitGifToFrames(
  file: File,
  format: 'png' | 'jpeg',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { frames } = await decodeGifToFrames(file);
  const zip = new JSZip();
  const baseName = stripExt(file.name);
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  const gallery: { url: string; label: string }[] = [];

  for (let i = 0; i < frames.length; i++) {
    const blob = await canvasToBlob(frames[i].canvas, mime, 0.92);
    zip.file(`${baseName}_frame_${String(i + 1).padStart(3, '0')}.${ext}`, blob);
    if (i < 48) {
      gallery.push({ url: URL.createObjectURL(blob), label: `Frame ${i + 1} (${frames[i].delay}ms)` });
    }
    onProgress?.(Math.round(((i + 1) / frames.length) * 90));
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `${baseName}_frames.zip`,
    originalSize: file.size,
    gallery,
    summary: `Extracted all ${frames.length} frames as ${ext.toUpperCase()} inside a ZIP archive.`
  };
}

export async function gifToSpriteSheet(
  file: File,
  columns: number,
  spacing: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { width, height, frames } = await decodeGifToFrames(file);
  const cols = Math.max(1, Math.min(frames.length, columns));
  const rows = Math.ceil(frames.length / cols);

  const sheet = document.createElement('canvas');
  sheet.width = cols * width + (cols - 1) * spacing;
  sheet.height = rows * height + (rows - 1) * spacing;
  const ctx = sheet.getContext('2d')!;

  frames.forEach((f, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    ctx.drawImage(f.canvas, col * (width + spacing), row * (height + spacing));
  });

  const blob = await canvasToBlob(sheet, 'image/png');
  onProgress?.(100);
  return {
    blob,
    filename: `${stripExt(file.name)}_spritesheet.png`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Packed ${frames.length} frames into a ${cols}x${rows} sprite sheet (${sheet.width}x${sheet.height} px).`
  };
}

export async function cutSpriteSheet(
  file: File,
  cols: number,
  rows: number,
  outputMode: 'zip' | 'gif',
  delayMs: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  const tileW = Math.floor(img.naturalWidth / Math.max(1, cols));
  const tileH = Math.floor(img.naturalHeight / Math.max(1, rows));
  const frames: MediaFrame[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = document.createElement('canvas');
      tile.width = tileW;
      tile.height = tileH;
      tile.getContext('2d')!.drawImage(img, c * tileW, r * tileH, tileW, tileH, 0, 0, tileW, tileH);
      frames.push({ canvas: tile, delay: delayMs });
    }
  }

  if (outputMode === 'gif') {
    const blob = encodeFramesToGifBlob(frames, { onProgress });
    return {
      blob,
      filename: `${stripExt(file.name)}_animated.gif`,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Sliced ${cols}x${rows} sheet into a ${frames.length}-frame animated GIF.`
    };
  }

  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  for (let i = 0; i < frames.length; i++) {
    const b = await canvasToBlob(frames[i].canvas, 'image/png');
    zip.file(`tile_${String(i + 1).padStart(3, '0')}.png`, b);
    if (i < 48) gallery.push({ url: URL.createObjectURL(b), label: `Tile ${i + 1}` });
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `${stripExt(file.name)}_tiles.zip`,
    gallery,
    summary: `Sliced sprite sheet into ${frames.length} PNG tiles (${tileW}x${tileH} px each).`
  };
}
