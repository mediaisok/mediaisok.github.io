import type { MediaFrame } from './mediaUtils';
import { formatBytes, stripExt, canvasToBlob } from './mediaUtils';
import type { MediaOutput } from '../types/tools';

/**
 * Encodes an AudioBuffer to MP3 in the browser using @breezystack/lamejs (lazy-loaded).
 */
export async function audioBufferToMp3Blob(buffer: AudioBuffer, kbps = 192): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const floatToInt16 = (arr: Float32Array): Int16Array => {
    const out = new Int16Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      const s = Math.max(-1, Math.min(1, arr[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };

  const left = floatToInt16(buffer.getChannelData(0));
  const right = channels === 2 ? floatToInt16(buffer.getChannelData(1)) : left;

  const mp3Data: Uint8Array[] = [];
  const blockSize = 1152;
  for (let i = 0; i < left.length; i += blockSize) {
    const lChunk = left.subarray(i, i + blockSize);
    const rChunk = right.subarray(i, i + blockSize);
    const encoded = channels === 2
      ? encoder.encodeBuffer(lChunk, rChunk)
      : encoder.encodeBuffer(lChunk);
    if (encoded.length > 0) mp3Data.push(new Uint8Array(encoded));
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) mp3Data.push(new Uint8Array(flushed));

  return new Blob(mp3Data as unknown as BlobPart[], { type: 'audio/mpeg' });
}

/**
 * Checks if browser supports WebCodecs VideoEncoder for H.264 MP4 export.
 */
export function supportsWebCodecsMp4(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

/**
 * Faster-than-realtime MP4 (H.264) video processing via WebCodecs + mp4-muxer.
 * Falls back cleanly if VideoEncoder or codec config is unsupported.
 */
export async function exportVideoAsMp4WebCodecs(
  file: File,
  options: {
    startSec?: number;
    endSec?: number;
    targetWidth?: number;
    rotate?: 0 | 90 | 180 | 270;
    flipH?: boolean;
    filter?: string;
    speed?: number;
    fps?: number;
  },
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (!supportsWebCodecsMp4()) {
    throw new Error('WebCodecs MP4 export is not supported in this browser. Switch output format to WebM.');
  }

  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');

  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;

  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error('Failed to load video file.'));
  });

  const start = Math.max(0, options.startSec ?? 0);
  const end = Math.min(
    video.duration,
    options.endSec && options.endSec > start ? options.endSec : video.duration
  );
  const speed = Math.max(0.25, Math.min(4, options.speed ?? 1));
  const fps = Math.min(30, Math.max(10, options.fps ?? 24));
  const angle = options.rotate ?? 0;
  const swap = angle === 90 || angle === 270;

  const rawW = options.targetWidth && options.targetWidth > 0 ? options.targetWidth : video.videoWidth;
  const rawH = Math.round((video.videoHeight / video.videoWidth) * rawW);
  // H.264 requires even dimensions
  const outW = ((swap ? rawH : rawW) >> 1) << 1;
  const outH = ((swap ? rawW : rawH) >> 1) << 1;
  const drawW = ((rawW) >> 1) << 1;
  const drawH = ((rawH) >> 1) << 1;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: outW, height: outH },
    fastStart: 'in-memory'
  });

  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      throw err;
    }
  });

  encoder.configure({
    codec: 'avc1.4d002a',
    width: outW,
    height: outH,
    bitrate: 3_500_000,
    framerate: fps
  });

  const sourceDuration = Math.max(0.1, end - start);
  const outDuration = sourceDuration / speed;
  const totalFrames = Math.max(1, Math.min(900, Math.floor(outDuration * fps)));
  const frameDurationUs = Math.round(1_000_000 / fps);

  try {
    for (let i = 0; i < totalFrames; i++) {
      const t = Math.min(end, start + (i / fps) * speed);
      video.currentTime = t;
      await new Promise<void>((res) => {
        video.onseeked = () => res();
      });

      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, outW, outH);
      if (options.filter) ctx.filter = options.filter;
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.scale(options.flipH ? -1 : 1, 1);
      ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const vf = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs
      });
      encoder.encode(vf, { keyFrame: i % (fps * 2) === 0 });
      vf.close();

      if (encoder.encodeQueueSize > 8) {
        await encoder.flush();
      }
      onProgress?.(Math.min(95, Math.round(((i + 1) / totalFrames) * 95)));
    }

    await encoder.flush();
    encoder.close();
    muxer.finalize();
  } finally {
    URL.revokeObjectURL(url);
  }

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  onProgress?.(100);
  return {
    blob,
    filename: `${stripExt(file.name)}_edited.mp4`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'video',
    summary: `Exported H.264 MP4 via WebCodecs (${outW}x${outH}, ${totalFrames} frames, ${formatBytes(blob.size)}).`
  };
}

/**
 * Encodes MediaFrames into an Animated PNG (APNG) using upng-js.
 */
export async function encodeFramesToApngBlob(
  frames: MediaFrame[],
  maxColors = 0, // 0 = lossless 32-bit RGBA
  onProgress?: (pct: number) => void
): Promise<Blob> {
  if (frames.length === 0) throw new Error('No frames to encode.');
  const UPNG = await import('upng-js');
  const w = frames[0].canvas.width;
  const h = frames[0].canvas.height;
  const buffers: ArrayBuffer[] = [];
  const delays: number[] = [];

  for (let i = 0; i < frames.length; i++) {
    const ctx = frames[i].canvas.getContext('2d', { willReadFrequently: true })!;
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const copy = new Uint8Array(rgba.byteLength);
    copy.set(rgba);
    buffers.push(copy.buffer);
    delays.push(Math.max(20, Math.round(frames[i].delay)));
    onProgress?.(Math.round(((i + 1) / frames.length) * 80));
  }

  const apngBuffer = UPNG.encode(buffers, w, h, maxColors, delays);
  onProgress?.(100);
  return new Blob([apngBuffer], { type: 'image/png' });
}

/**
 * Decodes APNG or Animated WebP (via ImageDecoder API where supported) into MediaFrames.
 */
export async function decodeApngOrWebpToFrames(file: File): Promise<{
  width: number;
  height: number;
  frames: MediaFrame[];
}> {
  const isPng = file.type === 'image/png' || /\.(png|apng)$/i.test(file.name);
  if (isPng) {
    const UPNG = await import('upng-js');
    const buf = await file.arrayBuffer();
    const decoded = UPNG.decode(buf);
    const rgbaFrames = UPNG.toRGBA8(decoded);
    const frames: MediaFrame[] = rgbaFrames.map((ab, idx) => {
      const c = document.createElement('canvas');
      c.width = decoded.width;
      c.height = decoded.height;
      const ctx = c.getContext('2d')!;
      const imgData = ctx.createImageData(decoded.width, decoded.height);
      imgData.data.set(new Uint8ClampedArray(ab));
      ctx.putImageData(imgData, 0, 0);
      const delay = decoded.frames?.[idx]?.delay || 100;
      return { canvas: c, delay: delay > 0 ? delay : 100 };
    });
    return { width: decoded.width, height: decoded.height, frames };
  }

  // Animated WebP via WebCodecs ImageDecoder API
  const ImageDecoderCtor = (window as unknown as { ImageDecoder?: new (init: { data: BufferSource; type: string }) => {
    tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
    decode: (opts: { frameIndex: number }) => Promise<{ image: VideoFrame }>;
    close: () => void;
  } }).ImageDecoder;

  if (ImageDecoderCtor) {
    const buf = await file.arrayBuffer();
    const decoder = new ImageDecoderCtor({ data: buf, type: file.type || 'image/webp' });
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount || 1;
    const frames: MediaFrame[] = [];
    let width = 0;
    let height = 0;

    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      width = image.displayWidth;
      height = image.displayHeight;
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      c.getContext('2d')!.drawImage(image, 0, 0);
      const delayMs = image.duration ? Math.max(20, Math.round(image.duration / 1000)) : 100;
      image.close();
      frames.push({ canvas: c, delay: delayMs });
    }
    decoder.close();
    return { width, height, frames };
  }

  throw new Error('Animated WebP decoding requires a Chromium-based browser with ImageDecoder support. Try APNG or GIF.');
}

/**
 * Convert between Animated GIF, APNG, and Animated WebP or split APNG/WebP frames.
 */
export async function convertOrSplitAnimatedFormat(
  files: File[],
  mode: 'to-apng' | 'apng-webp-to-gif' | 'split-zip',
  delayMs: number,
  lossyColors: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload an animated image (GIF, APNG, WebP) or multiple static images.');

  const { loadMediaFrames, encodeFramesToGifBlobAsync } = await import('./mediaUtils');

  if (mode === 'to-apng') {
    let frames: MediaFrame[] = [];
    if (files.length === 1) {
      const loaded = await loadMediaFrames(files[0]);
      frames = loaded.frames;
    } else {
      const { loadImageFromFile } = await import('./mediaUtils');
      const imgs = await Promise.all(files.map(loadImageFromFile));
      const w = imgs[0].naturalWidth;
      const h = imgs[0].naturalHeight;
      frames = imgs.map((img) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(img, 0, 0, w, h);
        return { canvas: c, delay: delayMs };
      });
    }

    const blob = await encodeFramesToApngBlob(frames, lossyColors, onProgress);
    return {
      blob,
      filename: `${stripExt(files[0].name)}_animated.png`,
      originalSize: files.reduce((s, f) => s + f.size, 0),
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Encoded ${frames.length}-frame Animated PNG (${formatBytes(blob.size)}, ${lossyColors === 0 ? 'lossless 32-bit RGBA' : `${lossyColors} colors`}).`
    };
  }

  // Decode APNG or Animated WebP
  const file = files[0];
  const decoded = await decodeApngOrWebpToFrames(file);

  if (mode === 'apng-webp-to-gif') {
    const blob = await encodeFramesToGifBlobAsync(decoded.frames, {
      transparent: true,
      onProgress
    });
    return {
      blob,
      filename: `${stripExt(file.name)}.gif`,
      originalSize: file.size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Converted ${decoded.frames.length} animated frames to GIF (${formatBytes(blob.size)}).`
    };
  }

  // Split to ZIP
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  for (let i = 0; i < decoded.frames.length; i++) {
    const b = await canvasToBlob(decoded.frames[i].canvas, 'image/png');
    zip.file(`frame_${String(i + 1).padStart(4, '0')}.png`, b);
    if (i < 24) gallery.push({ url: URL.createObjectURL(b), label: `#${i + 1} (${decoded.frames[i].delay}ms)` });
    onProgress?.(Math.round(((i + 1) / decoded.frames.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `${stripExt(file.name)}_frames.zip`,
    gallery,
    summary: `Extracted ${decoded.frames.length} frames from ${file.name}.`
  };
}
