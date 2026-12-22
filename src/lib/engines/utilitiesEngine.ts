import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import JSZip from 'jszip';
import type { MediaOutput } from '../../types/tools';
import { canvasToBlob, formatBytes, loadImageFromFile, stripExt } from '../mediaUtils';

export async function generateQrCode(
  text: string,
  size: number,
  darkColor: string,
  lightColor: string,
  format: 'png' | 'svg'
): Promise<MediaOutput> {
  if (!text.trim()) throw new Error('Enter text or a URL for the QR code.');

  if (format === 'svg') {
    const svg = await QRCode.toString(text, {
      type: 'svg',
      width: size,
      color: { dark: darkColor, light: lightColor },
      margin: 2
    });
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    return {
      blob,
      filename: 'qrcode.svg',
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Generated scalable SVG QR code (${size}px).`
    };
  }

  const dataUrl = await QRCode.toDataURL(text, {
    width: size,
    color: { dark: darkColor, light: lightColor },
    margin: 2
  });
  const blob = await fetch(dataUrl).then((r) => r.blob());
  return {
    blob,
    filename: 'qrcode.png',
    previewUrl: dataUrl,
    previewType: 'image',
    summary: `Generated ${size}x${size} PNG QR code.`
  };
}

export async function generateBarcode(
  value: string,
  barcodeFormat: string,
  showText: boolean
): Promise<MediaOutput> {
  if (!value.trim()) throw new Error('Enter a barcode value.');
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, value.trim(), {
    format: barcodeFormat,
    displayValue: showText,
    lineColor: '#18181b',
    background: '#ffffff',
    width: 2,
    height: 90,
    margin: 16
  });
  const blob = await canvasToBlob(canvas, 'image/png');
  return {
    blob,
    filename: `barcode_${barcodeFormat.toLowerCase()}.png`,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Generated ${barcodeFormat} barcode (${canvas.width}x${canvas.height} px).`
  };
}

export async function inspectAndStripExif(file: File): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // Detect EXIF marker (APP1 0xFFE1) in JPEG
  let hasExif = false;
  for (let i = 0; i < Math.min(bytes.length - 4, 65536); i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xe1) {
      hasExif = true;
      break;
    }
  }

  // Re-encode through canvas to guarantee 100% metadata/EXIF removal
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const ext = mime === 'image/png' ? 'png' : 'jpg';
  const cleanBlob = await canvasToBlob(c, mime, 0.94);

  const report = [
    `File Name:      ${file.name}`,
    `MIME Type:      ${file.type || 'unknown'}`,
    `Original Size:  ${formatBytes(file.size)}`,
    `Dimensions:     ${img.naturalWidth} x ${img.naturalHeight} px`,
    `Last Modified:  ${new Date(file.lastModified).toISOString()}`,
    `EXIF Segment:   ${hasExif ? 'Detected (stripped in cleaned download)' : 'None detected'}`,
    `Cleaned Size:   ${formatBytes(cleanBlob.size)}`
  ].join('\n');

  return {
    blob: cleanBlob,
    filename: `${stripExt(file.name)}_no_exif.${ext}`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(cleanBlob),
    previewType: 'image',
    previewText: report,
    summary: `Inspected metadata and produced a clean EXIF-free ${ext.toUpperCase()}.`
  };
}

export async function inspectAndStripExifBatch(
  files: File[],
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 1) {
    onProgress?.(100);
    return inspectAndStripExif(files[0]);
  }
  const zip = new JSZip();
  const reports: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const res = await inspectAndStripExif(files[i]);
    if (res.blob && res.filename) zip.file(res.filename, res.blob);
    if (res.previewText) reports.push(res.previewText);
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: 'exif_stripped_batch.zip',
    previewText: reports.join('\n\n---\n\n'),
    summary: `Stripped EXIF metadata from ${files.length} images (${formatBytes(zipBlob.size)} ZIP).`
  };
}

export async function compareTwoImages(fileA: File, fileB: File): Promise<MediaOutput> {
  const [imgA, imgB] = await Promise.all([loadImageFromFile(fileA), loadImageFromFile(fileB)]);
  const w = Math.max(imgA.naturalWidth, imgB.naturalWidth);
  const h = Math.max(imgA.naturalHeight, imgB.naturalHeight);

  const cA = document.createElement('canvas');
  cA.width = w;
  cA.height = h;
  cA.getContext('2d')!.drawImage(imgA, 0, 0);

  const cB = document.createElement('canvas');
  cB.width = w;
  cB.height = h;
  cB.getContext('2d')!.drawImage(imgB, 0, 0);

  const dA = cA.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const dB = cB.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;

  const diffC = document.createElement('canvas');
  diffC.width = w;
  diffC.height = h;
  const diffCtx = diffC.getContext('2d')!;
  const out = diffCtx.createImageData(w, h);

  let changed = 0;
  for (let i = 0; i < dA.length; i += 4) {
    const delta = Math.abs(dA[i] - dB[i]) + Math.abs(dA[i + 1] - dB[i + 1]) + Math.abs(dA[i + 2] - dB[i + 2]);
    if (delta > 35) {
      changed++;
      out.data[i] = 225;
      out.data[i + 1] = 29;
      out.data[i + 2] = 72;
      out.data[i + 3] = 255;
    } else {
      const gray = Math.round((dA[i] + dA[i + 1] + dA[i + 2]) / 3);
      out.data[i] = Math.min(255, gray + 45);
      out.data[i + 1] = Math.min(255, gray + 45);
      out.data[i + 2] = Math.min(255, gray + 45);
      out.data[i + 3] = 255;
    }
  }
  diffCtx.putImageData(out, 0, 0);
  const diffPct = ((changed / (w * h)) * 100).toFixed(2);
  const blob = await canvasToBlob(diffC, 'image/png');

  return {
    blob,
    filename: 'image_diff.png',
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Pixel difference: ${diffPct}% (${changed.toLocaleString()} pixels differ).`
  };
}

export async function createCollageOrPassport(
  files: File[],
  mode: 'collage' | 'passport',
  columns: number,
  gapPx: number
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload at least one photo.');
  const imgs = await Promise.all(files.map(loadImageFromFile));

  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;

  if (mode === 'passport') {
    // 4x6 inch sheet at 300 DPI (1800x1200) holding 6 standard 2x2 inch (600x600) passport photos
    c.width = 1800;
    c.height = 1200;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    const img = imgs[0];
    const minDim = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - minDim) / 2;
    const sy = (img.naturalHeight - minDim) / 2;

    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 3; col++) {
        ctx.drawImage(img, sx, sy, minDim, minDim, col * 600 + 8, r * 600 + 8, 584, 584);
      }
    }
    const blob = await canvasToBlob(c, 'image/jpeg', 0.95);
    return {
      blob,
      filename: 'passport_4x6_sheet.jpg',
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: 'Created printable 4x6" (300 DPI) passport photo sheet with 6 copies (2x2" each).'
    };
  }

  const cols = Math.max(1, Math.min(imgs.length, columns));
  const rows = Math.ceil(imgs.length / cols);
  const cell = 500;
  c.width = cols * cell + (cols + 1) * gapPx;
  c.height = rows * cell + (rows + 1) * gapPx;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  imgs.forEach((img, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const minDim = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - minDim) / 2;
    const sy = (img.naturalHeight - minDim) / 2;
    ctx.drawImage(
      img,
      sx,
      sy,
      minDim,
      minDim,
      gapPx + col * (cell + gapPx),
      gapPx + row * (cell + gapPx),
      cell,
      cell
    );
  });

  const blob = await canvasToBlob(c, 'image/jpeg', 0.93);
  return {
    blob,
    filename: 'collage.jpg',
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Built ${cols}x${rows} photo collage (${c.width}x${c.height} px).`
  };
}

export async function bulkRenameToZip(
  files: File[],
  prefix: string,
  suffix: string,
  findPattern: string,
  replaceWith: string,
  addNumbering: boolean
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload files to rename.');
  const zip = new JSZip();
  const mapping: string[] = [];

  files.forEach((file, idx) => {
    const dot = file.name.lastIndexOf('.');
    const base = dot > 0 ? file.name.slice(0, dot) : file.name;
    const ext = dot > 0 ? file.name.slice(dot) : '';

    let nextBase = base;
    if (findPattern) {
      try {
        nextBase = nextBase.replace(new RegExp(findPattern, 'g'), replaceWith);
      } catch {
        nextBase = nextBase.split(findPattern).join(replaceWith);
      }
    }
    const num = addNumbering ? `_${String(idx + 1).padStart(3, '0')}` : '';
    const newName = `${prefix}${nextBase}${suffix}${num}${ext}`;
    zip.file(newName, file);
    mapping.push(`${file.name}  ->  ${newName}`);
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  return {
    blob,
    filename: 'renamed_files.zip',
    previewText: mapping.join('\n'),
    previewType: 'text',
    summary: `Renamed ${files.length} file(s) and packaged into renamed_files.zip.`
  };
}
