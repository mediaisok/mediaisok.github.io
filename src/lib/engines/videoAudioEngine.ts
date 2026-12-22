import JSZip from 'jszip';
import type { MediaOutput } from '../../types/tools';
import { canvasToBlob, formatBytes, loadImageFromFile, stripExt } from '../mediaUtils';

export async function processVideoInBrowser(
  file: File,
  options: {
    startSec?: number;
    endSec?: number;
    targetWidth?: number;
    rotate?: 0 | 90 | 180 | 270;
    flipH?: boolean;
    filter?: string;
    speed?: number;
    mute?: boolean;
    format?: 'webm' | 'mp4';
  },
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (options.format === 'mp4') {
    const { exportVideoAsMp4WebCodecs } = await import('../advancedEncoders');
    return exportVideoAsMp4WebCodecs(file, options, onProgress);
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.muted = Boolean(options.mute);

  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error('Failed to load video file.'));
  });

  const start = Math.max(0, options.startSec ?? 0);
  const end = Math.min(
    video.duration,
    options.endSec && options.endSec > start ? options.endSec : video.duration
  );
  const speed = options.speed ?? 1;
  const angle = options.rotate ?? 0;
  const swap = angle === 90 || angle === 270;

  const baseW = options.targetWidth && options.targetWidth > 0 ? options.targetWidth : video.videoWidth;
  const baseH = Math.round((video.videoHeight / video.videoWidth) * baseW);
  const canvas = document.createElement('canvas');
  canvas.width = swap ? baseH : baseW;
  canvas.height = swap ? baseW : baseH;
  const ctx = canvas.getContext('2d')!;

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([...canvasStream.getVideoTracks()]);

  // Preserve audio track if not muted and supported
  let audioCtx: AudioContext | null = null;
  if (!options.mute) {
    try {
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
    } catch {
      // Video has no audio track or browser restricted capture
    }
  }

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';
  const recorder = new MediaRecorder(combinedStream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((res) => {
    recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
  });

  video.currentTime = start;
  video.playbackRate = speed;
  await new Promise<void>((res) => {
    video.onseeked = () => res();
  });

  recorder.start();
  await video.play();

  let rafId = 0;
  const drawLoop = () => {
    if (video.paused || video.ended || video.currentTime >= end) {
      video.pause();
      if (recorder.state === 'recording') recorder.stop();
      cancelAnimationFrame(rafId);
      return;
    }
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (options.filter) ctx.filter = options.filter;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(options.flipH ? -1 : 1, 1);
    ctx.drawImage(video, -baseW / 2, -baseH / 2, baseW, baseH);
    ctx.restore();

    const pct = Math.min(99, Math.round(((video.currentTime - start) / Math.max(0.1, end - start)) * 100));
    onProgress?.(pct);
    rafId = requestAnimationFrame(drawLoop);
  };
  rafId = requestAnimationFrame(drawLoop);

  const blob = await done;
  URL.revokeObjectURL(url);
  await audioCtx?.close();
  onProgress?.(100);

  return {
    blob,
    filename: `${stripExt(file.name)}_edited.webm`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'video',
    summary: `Exported WebM video (${canvas.width}x${canvas.height}, ${formatBytes(blob.size)}).`
  };
}

export async function videoToImageSequence(
  file: File,
  fps: number,
  format: 'jpeg' | 'png',
  maxFrames: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;

  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error('Could not decode video.'));
  });

  const step = 1 / Math.max(0.5, fps);
  const total = Math.min(maxFrames, Math.max(1, Math.floor(video.duration / step)));
  const zip = new JSZip();
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const gallery: { url: string; label: string }[] = [];

  try {
    for (let i = 0; i < total; i++) {
      const t = Math.min(video.duration, i * step);
      video.currentTime = t;
      await new Promise<void>((res) => {
        video.onseeked = () => res();
      });
      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext('2d')!.drawImage(video, 0, 0);
      const b = await canvasToBlob(c, mime, 0.9);
      zip.file(`frame_${String(i + 1).padStart(4, '0')}.${ext}`, b);
      if (i < 24) gallery.push({ url: URL.createObjectURL(b), label: `${t.toFixed(2)}s` });
      onProgress?.(Math.round(((i + 1) / total) * 90));
    }
  } finally {
    URL.revokeObjectURL(url);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `${stripExt(file.name)}_frames.zip`,
    gallery,
    summary: `Extracted ${total} ${ext.toUpperCase()} frames from video.`
  };
}

export async function captureVideoFrame(
  file: File,
  timestampSec: number,
  format: 'png' | 'jpeg'
): Promise<MediaOutput> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;

  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error('Could not open video.'));
  });

  video.currentTime = Math.min(video.duration, Math.max(0, timestampSec));
  await new Promise<void>((res) => {
    video.onseeked = () => res();
  });

  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  c.getContext('2d')!.drawImage(video, 0, 0);
  URL.revokeObjectURL(url);

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  const blob = await canvasToBlob(c, mime, 0.94);
  return {
    blob,
    filename: `${stripExt(file.name)}_${timestampSec.toFixed(1)}s.${ext}`,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Captured ${c.width}x${c.height} frame at ${timestampSec.toFixed(2)}s.`
  };
}

export async function imagesToVideo(
  files: File[],
  secondsPerImage: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload at least one image.');
  const imgs = await Promise.all(files.map(loadImageFromFile));
  const w = Math.min(1280, imgs[0].naturalWidth);
  const h = Math.round((imgs[0].naturalHeight / imgs[0].naturalWidth) * w);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const done = new Promise<Blob>((res) => {
    recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start();
  for (let i = 0; i < imgs.length; i++) {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / imgs[i].naturalWidth, h / imgs[i].naturalHeight);
    const dw = imgs[i].naturalWidth * scale;
    const dh = imgs[i].naturalHeight * scale;
    ctx.drawImage(imgs[i], (w - dw) / 2, (h - dh) / 2, dw, dh);
    onProgress?.(Math.round(((i + 1) / imgs.length) * 95));
    await new Promise((r) => setTimeout(r, Math.max(200, secondsPerImage * 1000)));
  }
  recorder.stop();
  const blob = await done;
  onProgress?.(100);

  return {
    blob,
    filename: 'slideshow.webm',
    previewUrl: URL.createObjectURL(blob),
    previewType: 'video',
    summary: `Created WebM slideshow from ${imgs.length} images (${secondsPerImage}s each).`
  };
}

// --- AUDIO UTILITIES (100% Web Audio API -> WAV) ---

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  const ctx = new AudioContext();
  try {
    const raw = await file.arrayBuffer();
    return await ctx.decodeAudioData(raw);
  } finally {
    await ctx.close();
  }
}

async function encodeAudioOutput(
  buffer: AudioBuffer,
  format: 'wav' | 'mp3' = 'wav'
): Promise<{ blob: Blob; ext: 'wav' | 'mp3' }> {
  if (format === 'mp3') {
    const { audioBufferToMp3Blob } = await import('../advancedEncoders');
    return { blob: await audioBufferToMp3Blob(buffer), ext: 'mp3' };
  }
  return { blob: audioBufferToWavBlob(buffer), ext: 'wav' };
}

export async function extractAudioFromVideo(
  file: File,
  format: 'wav' | 'mp3' = 'wav'
): Promise<MediaOutput> {
  const buffer = await decodeAudioFile(file);
  const { blob, ext } = await encodeAudioOutput(buffer, format);
  return {
    blob,
    filename: `${stripExt(file.name)}.${ext}`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'audio',
    summary: `Extracted ${buffer.duration.toFixed(1)}s audio (${buffer.sampleRate} Hz, ${buffer.numberOfChannels}ch ${ext.toUpperCase()}, ${formatBytes(blob.size)}).`
  };
}

export async function cutAndFadeAudio(
  file: File,
  startSec: number,
  endSec: number,
  volumePct: number,
  fadeInSec: number,
  fadeOutSec: number,
  format: 'wav' | 'mp3' = 'wav'
): Promise<MediaOutput> {
  const src = await decodeAudioFile(file);
  const s = Math.max(0, startSec);
  const e = Math.min(src.duration, endSec > s ? endSec : src.duration);
  const startSample = Math.floor(s * src.sampleRate);
  const endSample = Math.floor(e * src.sampleRate);
  const frameCount = Math.max(1, endSample - startSample);

  const off = new OfflineAudioContext(src.numberOfChannels, frameCount, src.sampleRate);
  const outBuf = off.createBuffer(src.numberOfChannels, frameCount, src.sampleRate);
  const gain = volumePct / 100;
  const fadeInSamples = Math.floor(fadeInSec * src.sampleRate);
  const fadeOutSamples = Math.floor(fadeOutSec * src.sampleRate);

  for (let ch = 0; ch < src.numberOfChannels; ch++) {
    const srcData = src.getChannelData(ch);
    const dstData = outBuf.getChannelData(ch);
    for (let i = 0; i < frameCount; i++) {
      let mult = gain;
      if (fadeInSamples > 0 && i < fadeInSamples) mult *= i / fadeInSamples;
      if (fadeOutSamples > 0 && i > frameCount - fadeOutSamples) {
        mult *= (frameCount - i) / fadeOutSamples;
      }
      dstData[i] = srcData[startSample + i] * mult;
    }
  }

  const { blob, ext } = await encodeAudioOutput(outBuf, format);
  return {
    blob,
    filename: `${stripExt(file.name)}_edited.${ext}`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'audio',
    summary: `Trimmed to ${(e - s).toFixed(1)}s ${ext.toUpperCase()} (volume ${volumePct}%, fade in ${fadeInSec}s / out ${fadeOutSec}s).`
  };
}

export async function mergeAudioFiles(
  files: File[],
  format: 'wav' | 'mp3' = 'wav'
): Promise<MediaOutput> {
  if (files.length < 2) throw new Error('Upload at least 2 audio files to merge.');
  const buffers = await Promise.all(files.map(decodeAudioFile));
  const sampleRate = buffers[0].sampleRate;
  const channels = Math.max(...buffers.map((b) => b.numberOfChannels));
  const totalLen = buffers.reduce((sum, b) => sum + b.length, 0);

  const off = new OfflineAudioContext(channels, totalLen, sampleRate);
  const merged = off.createBuffer(channels, totalLen, sampleRate);

  let cursor = 0;
  for (const buf of buffers) {
    for (let ch = 0; ch < channels; ch++) {
      const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
      merged.getChannelData(ch).set(src, cursor);
    }
    cursor += buf.length;
  }

  const { blob, ext } = await encodeAudioOutput(merged, format);
  return {
    blob,
    filename: `merged_audio.${ext}`,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'audio',
    summary: `Merged ${files.length} audio tracks into ${ext.toUpperCase()} (${(totalLen / sampleRate).toFixed(1)}s total).`
  };
}

export async function audioSpeedOrWaveform(
  file: File,
  mode: 'speed' | 'waveform',
  speedRate: number,
  waveColor: string,
  format: 'wav' | 'mp3' = 'wav'
): Promise<MediaOutput> {
  const src = await decodeAudioFile(file);

  if (mode === 'waveform') {
    const w = 1200;
    const h = 300;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const data = src.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / w));
    ctx.fillStyle = waveColor;
    for (let x = 0; x < w; x++) {
      let min = 1;
      let max = -1;
      const start = x * step;
      for (let j = 0; j < step && start + j < data.length; j++) {
        const v = data[start + j];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const yTop = ((1 - max) / 2) * h;
      const barH = Math.max(1, ((max - min) / 2) * h);
      ctx.fillRect(x, yTop, 1, barH);
    }

    const blob = await canvasToBlob(c, 'image/png');
    return {
      blob,
      filename: `${stripExt(file.name)}_waveform.png`,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'image',
      summary: `Rendered ${w}x${h} waveform image (${src.duration.toFixed(1)}s audio).`
    };
  }

  const rate = Math.max(0.25, Math.min(3, speedRate));
  const newLen = Math.max(1, Math.floor(src.length / rate));
  const off = new OfflineAudioContext(src.numberOfChannels, newLen, src.sampleRate);
  const node = off.createBufferSource();
  node.buffer = src;
  node.playbackRate.value = rate;
  node.connect(off.destination);
  node.start(0);
  const rendered = await off.startRendering();
  const { blob, ext } = await encodeAudioOutput(rendered, format);

  return {
    blob,
    filename: `${stripExt(file.name)}_${rate}x.${ext}`,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'audio',
    summary: `Adjusted audio speed to ${rate}x ${ext.toUpperCase()} (${rendered.duration.toFixed(1)}s).`
  };
}
