import { parseGIF, decompressFrames } from 'gifuct-js';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

export interface MediaFrame {
  canvas: HTMLCanvasElement;
  delay: number; // milliseconds
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
}

export function stripExt(name: string): string {
  return name.replace(/\.[^/.]+$/, '');
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function isGifFile(file: File): boolean {
  return file.type === 'image/gif' || /\.gif$/i.test(file.name);
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = url;
  });
}

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await loadImageFromUrl(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime = 'image/png',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Failed to encode ${mime}`))),
      mime,
      quality
    );
  });
}

export async function decodeGifToFrames(file: File): Promise<{
  width: number;
  height: number;
  frames: MediaFrame[];
  rawDelays: number[];
  disposals: number[];
}> {
  const buffer = await file.arrayBuffer();
  const parsed = parseGIF(buffer);
  const rawFrames = decompressFrames(parsed, true);

  if (!rawFrames || rawFrames.length === 0) {
    throw new Error('Could not decode any frames from this GIF.');
  }

  const width = parsed.lsd.width || rawFrames[0].dims.width;
  const height = parsed.lsd.height || rawFrames[0].dims.height;

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d', { willReadFrequently: true })!;

  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d', { willReadFrequently: true })!;

  const frames: MediaFrame[] = [];
  const rawDelays: number[] = [];
  const disposals: number[] = [];
  let prevState: ImageData | null = null;

  for (const frame of rawFrames) {
    if (frame.disposalType === 3) {
      prevState = compCtx.getImageData(0, 0, width, height);
    }

    patchCanvas.width = frame.dims.width;
    patchCanvas.height = frame.dims.height;
    const imgData = patchCtx.createImageData(frame.dims.width, frame.dims.height);
    imgData.data.set(frame.patch);
    patchCtx.putImageData(imgData, 0, 0);

    compCtx.drawImage(patchCanvas, frame.dims.left, frame.dims.top);

    const snap = document.createElement('canvas');
    snap.width = width;
    snap.height = height;
    snap.getContext('2d')!.drawImage(compCanvas, 0, 0);

    const delayMs = frame.delay && frame.delay > 0 ? frame.delay : 100;
    frames.push({ canvas: snap, delay: delayMs });
    rawDelays.push(delayMs);
    disposals.push(frame.disposalType);

    if (frame.disposalType === 2) {
      compCtx.clearRect(frame.dims.left, frame.dims.top, frame.dims.width, frame.dims.height);
    } else if (frame.disposalType === 3 && prevState) {
      compCtx.putImageData(prevState, 0, 0);
    }
  }

  return { width, height, frames, rawDelays, disposals };
}

export async function loadMediaFrames(file: File): Promise<{
  isAnimated: boolean;
  width: number;
  height: number;
  frames: MediaFrame[];
}> {
  if (isGifFile(file)) {
    const decoded = await decodeGifToFrames(file);
    return {
      isAnimated: decoded.frames.length > 1,
      width: decoded.width,
      height: decoded.height,
      frames: decoded.frames
    };
  }

  const img = await loadImageFromFile(file);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  return {
    isAnimated: false,
    width: canvas.width,
    height: canvas.height,
    frames: [{ canvas, delay: 100 }]
  };
}

export function encodeFramesToGifBlob(
  frames: MediaFrame[],
  options?: {
    maxColors?: number;
    repeat?: number; // 0 = infinite, -1 = no loop, N = N loops
    transparent?: boolean;
    onProgress?: (pct: number) => void;
  }
): Blob {
  if (frames.length === 0) throw new Error('No frames to encode.');
  const maxColors = Math.min(256, Math.max(8, options?.maxColors ?? 256));
  const repeat = options?.repeat ?? 0;
  const useAlpha = options?.transparent ?? false;
  const gif = GIFEncoder();

  for (let i = 0; i < frames.length; i++) {
    const { canvas, delay } = frames[i];
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const format = useAlpha ? 'rgba4444' : 'rgb565';
    const palette = quantize(data, maxColors, { format, oneBitAlpha: useAlpha });
    const index = applyPalette(data, palette, format);

    let transparentIndex: number | undefined;
    if (useAlpha) {
      transparentIndex = palette.findIndex((p) => p.length >= 4 && p[3] === 0);
      if (transparentIndex === -1) transparentIndex = undefined;
    }

    gif.writeFrame(index, width, height, {
      palette,
      delay: Math.max(20, Math.round(delay)),
      repeat: i === 0 ? repeat : undefined,
      transparent: transparentIndex !== undefined,
      transparentIndex,
      dispose: useAlpha ? 2 : 1
    });
    options?.onProgress?.(Math.round(((i + 1) / frames.length) * 95));
  }

  gif.finish();
  options?.onProgress?.(100);
  return new Blob([gif.bytes() as unknown as BlobPart], { type: 'image/gif' });
}

export async function encodeFramesToGifBlobAsync(
  frames: MediaFrame[],
  options?: {
    maxColors?: number;
    repeat?: number;
    transparent?: boolean;
    onProgress?: (pct: number) => void;
  }
): Promise<Blob> {
  if (frames.length === 0) throw new Error('No frames to encode.');
  const maxColors = Math.min(256, Math.max(8, options?.maxColors ?? 256));
  const repeat = options?.repeat ?? 0;
  const useAlpha = options?.transparent ?? false;

  if (typeof Worker !== 'undefined') {
    try {
      const workerFrames = frames.map((f) => {
        const ctx = f.canvas.getContext('2d', { willReadFrequently: true })!;
        const imgData = ctx.getImageData(0, 0, f.canvas.width, f.canvas.height);
        return {
          data: imgData.data,
          width: f.canvas.width,
          height: f.canvas.height,
          delay: f.delay
        };
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        const worker = new Worker(new URL('./gifEncoder.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<{ type: string; pct?: number; buffer?: ArrayBuffer; message?: string }>) => {
          if (e.data.type === 'progress' && typeof e.data.pct === 'number') {
            options?.onProgress?.(e.data.pct);
          } else if (e.data.type === 'done' && e.data.buffer) {
            options?.onProgress?.(100);
            worker.terminate();
            resolve(new Blob([e.data.buffer], { type: 'image/gif' }));
          } else if (e.data.type === 'error') {
            worker.terminate();
            reject(new Error(e.data.message || 'Worker GIF encode error'));
          }
        };
        worker.onerror = (err) => {
          worker.terminate();
          reject(err);
        };
        worker.postMessage({ frames: workerFrames, maxColors, repeat, useAlpha });
      });
      return blob;
    } catch {
      // Fallback to synchronous main-thread encoder
    }
  }

  return encodeFramesToGifBlob(frames, options);
}

export async function finalizeProcessedFrames(
  frames: MediaFrame[],
  isAnimated: boolean,
  baseName: string,
  suffix: string,
  originalSize: number,
  options?: { maxColors?: number; repeat?: number; transparent?: boolean; onProgress?: (pct: number) => void }
): Promise<{ blob: Blob; filename: string; previewUrl: string; summary: string; originalSize: number }> {
  if (isAnimated || frames.length > 1) {
    const blob = await encodeFramesToGifBlobAsync(frames, options);
    return {
      blob,
      filename: `${baseName}_${suffix}.gif`,
      previewUrl: URL.createObjectURL(blob),
      originalSize,
      summary: `Processed ${frames.length} animated GIF frames (${formatBytes(originalSize)} -> ${formatBytes(blob.size)}).`
    };
  }

  const blob = await canvasToBlob(frames[0].canvas, 'image/png', 0.94);
  options?.onProgress?.(100);
  return {
    blob,
    filename: `${baseName}_${suffix}.png`,
    previewUrl: URL.createObjectURL(blob),
    originalSize,
    summary: `Processed image (${frames[0].canvas.width}x${frames[0].canvas.height}, ${formatBytes(blob.size)}).`
  };
}
