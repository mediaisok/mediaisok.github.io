import JSZip from 'jszip';
import type { MediaOutput } from '../../types/tools';
import { canvasToBlob, formatBytes, loadImageFromFile, stripExt } from '../mediaUtils';
import { audioBufferToMp3Blob, supportsWebCodecsMp4 } from '../advancedEncoders';
import { audioBufferToWavBlob } from './videoAudioEngine';

// --- HELPERS ---

async function decodeAudio(file: File): Promise<AudioBuffer> {
  const ctx = new AudioContext();
  try {
    const raw = await file.arrayBuffer();
    return await ctx.decodeAudioData(raw);
  } finally {
    await ctx.close();
  }
}

async function encodeAudio(
  buffer: AudioBuffer,
  format: 'mp3' | 'wav',
  kbps = 192
): Promise<{ blob: Blob; ext: 'mp3' | 'wav' }> {
  if (format === 'mp3') {
    return { blob: await audioBufferToMp3Blob(buffer, kbps), ext: 'mp3' };
  }
  return { blob: audioBufferToWavBlob(buffer), ext: 'wav' };
}

async function loadVideoEl(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error(`Could not load video: ${file.name}`));
  });
  return { video, url };
}

// --- 1. VIDEO COMPRESSOR (Target MB + Resolution) ---

export async function compressVideoInBrowser(
  file: File,
  options: {
    targetMb: number;
    maxHeight: number;
    format: 'mp4' | 'webm';
    fps?: number;
  },
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { video, url } = await loadVideoEl(file);
  try {
    const duration = Math.max(0.5, video.duration || 5);
    const scale = options.maxHeight > 0 && video.videoHeight > options.maxHeight
      ? options.maxHeight / video.videoHeight
      : 1;
    const outW = (Math.max(160, Math.round(video.videoWidth * scale)) >> 1) << 1;
    const outH = (Math.max(120, Math.round(video.videoHeight * scale)) >> 1) << 1;

    // Reserve ~15% overhead for container & audio
    const totalBits = Math.max(0.5, options.targetMb) * 8 * 1024 * 1024 * 0.85;
    const videoBps = Math.max(200_000, Math.min(8_000_000, Math.floor(totalBits / duration)));

    if (options.format === 'mp4' && supportsWebCodecsMp4()) {
      const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
      const fps = Math.min(30, Math.max(12, options.fps ?? 24));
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
        bitrate: videoBps,
        framerate: fps
      });

      const totalFrames = Math.max(1, Math.min(900, Math.floor(duration * fps)));
      const frameDurUs = Math.round(1_000_000 / fps);
      video.muted = true;

      for (let i = 0; i < totalFrames; i++) {
        video.currentTime = Math.min(duration, i / fps);
        await new Promise<void>((res) => {
          video.onseeked = () => res();
        });
        ctx.drawImage(video, 0, 0, outW, outH);
        const vf = new VideoFrame(canvas, { timestamp: i * frameDurUs, duration: frameDurUs });
        encoder.encode(vf, { keyFrame: i % (fps * 2) === 0 });
        vf.close();
        if (encoder.encodeQueueSize > 8) await encoder.flush();
        onProgress?.(Math.min(95, Math.round(((i + 1) / totalFrames) * 95)));
      }

      await encoder.flush();
      encoder.close();
      muxer.finalize();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      onProgress?.(100);
      const saved = Math.round((1 - blob.size / Math.max(1, file.size)) * 100);
      return {
        blob,
        filename: `${stripExt(file.name)}_compressed.mp4`,
        originalSize: file.size,
        previewUrl: URL.createObjectURL(blob),
        previewType: 'video',
        summary: `Compressed MP4 (${outW}x${outH}, ~${Math.round(videoBps / 1000)} kbps): ${formatBytes(file.size)} -> ${formatBytes(blob.size)} (${saved >= 0 ? `${saved}% smaller` : 're-encoded'}).`
      };
    }

    // WebM fallback (preserves audio)
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d')!;
    const stream = new MediaStream([...canvas.captureStream(24).getVideoTracks()]);

    let audioCtx: AudioContext | null = null;
    try {
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // No audio track
    }

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: videoBps,
      audioBitsPerSecond: 96_000
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<Blob>((res) => {
      recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
    });

    video.currentTime = 0;
    recorder.start();
    await video.play();

    let raf = 0;
    const loop = () => {
      if (video.paused || video.ended) {
        if (recorder.state === 'recording') recorder.stop();
        cancelAnimationFrame(raf);
        return;
      }
      ctx.drawImage(video, 0, 0, outW, outH);
      onProgress?.(Math.min(98, Math.round((video.currentTime / duration) * 98)));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const blob = await done;
    await audioCtx?.close();
    onProgress?.(100);
    const saved = Math.round((1 - blob.size / Math.max(1, file.size)) * 100);
    return {
      blob,
      filename: `${stripExt(file.name)}_compressed.webm`,
      originalSize: file.size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'video',
      summary: `Compressed WebM (${outW}x${outH}, ~${Math.round(videoBps / 1000)} kbps): ${formatBytes(file.size)} -> ${formatBytes(blob.size)} (${saved >= 0 ? `${saved}% smaller` : 're-encoded'}).`
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- 2. VIDEO CROPPER ---

export async function cropVideoInBrowser(
  file: File,
  marginsPct: { top: number; right: number; bottom: number; left: number },
  format: 'webm' | 'mp4',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { video, url } = await loadVideoEl(file);
  try {
    const sx = Math.round((marginsPct.left / 100) * video.videoWidth);
    const sy = Math.round((marginsPct.top / 100) * video.videoHeight);
    const rawSw = Math.max(32, Math.round(video.videoWidth - sx - (marginsPct.right / 100) * video.videoWidth));
    const rawSh = Math.max(32, Math.round(video.videoHeight - sy - (marginsPct.bottom / 100) * video.videoHeight));
    const sw = (rawSw >> 1) << 1;
    const sh = (rawSh >> 1) << 1;

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d')!;
    const duration = Math.max(0.2, video.duration || 3);

    if (format === 'mp4' && supportsWebCodecsMp4()) {
      const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
      const fps = 24;
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: { codec: 'avc', width: sw, height: sh },
        fastStart: 'in-memory'
      });
      const encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          throw err;
        }
      });
      encoder.configure({ codec: 'avc1.4d002a', width: sw, height: sh, bitrate: 3_500_000, framerate: fps });

      const totalFrames = Math.max(1, Math.min(900, Math.floor(duration * fps)));
      const frameDurUs = Math.round(1_000_000 / fps);
      video.muted = true;

      for (let i = 0; i < totalFrames; i++) {
        video.currentTime = Math.min(duration, i / fps);
        await new Promise<void>((res) => {
          video.onseeked = () => res();
        });
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
        const vf = new VideoFrame(canvas, { timestamp: i * frameDurUs, duration: frameDurUs });
        encoder.encode(vf, { keyFrame: i % (fps * 2) === 0 });
        vf.close();
        if (encoder.encodeQueueSize > 8) await encoder.flush();
        onProgress?.(Math.min(95, Math.round(((i + 1) / totalFrames) * 95)));
      }
      await encoder.flush();
      encoder.close();
      muxer.finalize();
      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      onProgress?.(100);
      return {
        blob,
        filename: `${stripExt(file.name)}_cropped.mp4`,
        originalSize: file.size,
        previewUrl: URL.createObjectURL(blob),
        previewType: 'video',
        summary: `Cropped video to ${sw}x${sh} MP4 (${formatBytes(blob.size)}).`
      };
    }

    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks()]);
    let audioCtx: AudioContext | null = null;
    try {
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // No audio
    }

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<Blob>((res) => {
      recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
    });

    video.currentTime = 0;
    recorder.start();
    await video.play();

    let raf = 0;
    const loop = () => {
      if (video.paused || video.ended) {
        if (recorder.state === 'recording') recorder.stop();
        cancelAnimationFrame(raf);
        return;
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
      onProgress?.(Math.min(98, Math.round((video.currentTime / duration) * 98)));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const blob = await done;
    await audioCtx?.close();
    onProgress?.(100);
    return {
      blob,
      filename: `${stripExt(file.name)}_cropped.webm`,
      originalSize: file.size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'video',
      summary: `Cropped video to ${sw}x${sh} WebM (${formatBytes(blob.size)}).`
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- 3. MERGE VIDEOS ---

export async function mergeVideosInBrowser(
  files: File[],
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length < 2) throw new Error('Upload at least 2 videos to merge.');
  const loaded = await Promise.all(files.map(loadVideoEl));
  try {
    const outW = Math.min(1280, loaded[0].video.videoWidth);
    const outH = Math.round((loaded[0].video.videoHeight / loaded[0].video.videoWidth) * outW);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d')!;

    const audioCtx = new AudioContext();
    const audioDest = audioCtx.createMediaStreamDestination();
    const combinedStream = new MediaStream([
      ...canvas.captureStream(30).getVideoTracks(),
      ...audioDest.stream.getAudioTracks()
    ]);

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

    recorder.start();
    const totalDur = loaded.reduce((acc, item) => acc + (item.video.duration || 1), 0);
    let elapsedDur = 0;

    for (let i = 0; i < loaded.length; i++) {
      const v = loaded[i].video;
      try {
        const src = audioCtx.createMediaElementSource(v);
        src.connect(audioDest);
      } catch {
        // Silent clip
      }
      v.currentTime = 0;
      await v.play();
      await new Promise<void>((resolve) => {
        let raf = 0;
        const draw = () => {
          if (v.paused || v.ended) {
            cancelAnimationFrame(raf);
            resolve();
            return;
          }
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, outW, outH);
          const scale = Math.min(outW / v.videoWidth, outH / v.videoHeight);
          const dw = v.videoWidth * scale;
          const dh = v.videoHeight * scale;
          ctx.drawImage(v, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
          onProgress?.(Math.min(98, Math.round(((elapsedDur + v.currentTime) / totalDur) * 98)));
          raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
      });
      elapsedDur += v.duration || 1;
    }

    recorder.stop();
    const blob = await done;
    await audioCtx.close();
    onProgress?.(100);
    return {
      blob,
      filename: 'merged_video.webm',
      previewUrl: URL.createObjectURL(blob),
      previewType: 'video',
      summary: `Merged ${files.length} videos (${outW}x${outH}, ${totalDur.toFixed(1)}s total, ${formatBytes(blob.size)}).`
    };
  } finally {
    loaded.forEach((l) => URL.revokeObjectURL(l.url));
  }
}

// --- 4. VIDEO LOOP & REVERSE ---

export async function loopOrReverseVideoInBrowser(
  file: File,
  mode: 'loop' | 'reverse',
  loopCount: number,
  fps = 20,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { video, url } = await loadVideoEl(file);
  try {
    const outW = (Math.min(960, video.videoWidth) >> 1) << 1;
    const outH = (Math.round((video.videoHeight / video.videoWidth) * outW) >> 1) << 1;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d')!;
    const duration = Math.max(0.2, video.duration || 3);

    if (mode === 'loop') {
      const loops = Math.max(2, Math.min(10, loopCount));
      const audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      try {
        const src = audioCtx.createMediaElementSource(video);
        src.connect(dest);
      } catch {
        // Silent
      }
      const stream = new MediaStream([
        ...canvas.captureStream(30).getVideoTracks(),
        ...dest.stream.getAudioTracks()
      ]);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const done = new Promise<Blob>((res) => {
        recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
      });

      recorder.start();
      for (let l = 0; l < loops; l++) {
        video.currentTime = 0;
        await video.play();
        await new Promise<void>((resolve) => {
          let raf = 0;
          const draw = () => {
            if (video.paused || video.ended) {
              cancelAnimationFrame(raf);
              resolve();
              return;
            }
            ctx.drawImage(video, 0, 0, outW, outH);
            onProgress?.(Math.min(98, Math.round(((l * duration + video.currentTime) / (loops * duration)) * 98)));
            raf = requestAnimationFrame(draw);
          };
          raf = requestAnimationFrame(draw);
        });
      }
      recorder.stop();
      const blob = await done;
      await audioCtx.close();
      onProgress?.(100);
      return {
        blob,
        filename: `${stripExt(file.name)}_loop_${loops}x.webm`,
        originalSize: file.size,
        previewUrl: URL.createObjectURL(blob),
        previewType: 'video',
        summary: `Looped video ${loops}x (${(duration * loops).toFixed(1)}s, ${formatBytes(blob.size)}).`
      };
    }

    // Reverse mode via WebCodecs MP4 (preferred) or WebM
    video.muted = true;
    const clampedFps = Math.min(24, Math.max(10, fps));
    const totalFrames = Math.max(2, Math.min(480, Math.floor(duration * clampedFps)));

    if (supportsWebCodecsMp4()) {
      const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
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
        bitrate: 3_000_000,
        framerate: clampedFps
      });
      const frameDurUs = Math.round(1_000_000 / clampedFps);

      for (let i = 0; i < totalFrames; i++) {
        const revIndex = totalFrames - 1 - i;
        video.currentTime = Math.max(0, Math.min(duration, (revIndex / totalFrames) * duration));
        await new Promise<void>((res) => {
          video.onseeked = () => res();
        });
        ctx.drawImage(video, 0, 0, outW, outH);
        const vf = new VideoFrame(canvas, { timestamp: i * frameDurUs, duration: frameDurUs });
        encoder.encode(vf, { keyFrame: i % (clampedFps * 2) === 0 });
        vf.close();
        if (encoder.encodeQueueSize > 8) await encoder.flush();
        onProgress?.(Math.min(95, Math.round(((i + 1) / totalFrames) * 95)));
      }
      await encoder.flush();
      encoder.close();
      muxer.finalize();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      onProgress?.(100);
      return {
        blob,
        filename: `${stripExt(file.name)}_reversed.mp4`,
        originalSize: file.size,
        previewUrl: URL.createObjectURL(blob),
        previewType: 'video',
        summary: `Reversed ${totalFrames} video frames to MP4 (${outW}x${outH}, ${formatBytes(blob.size)}).`
      };
    }

    // Fallback WebM
    const recorder = new MediaRecorder(canvas.captureStream(clampedFps), { mimeType: 'video/webm' });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<Blob>((res) => {
      recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
    });
    recorder.start();
    const stepMs = Math.round(1000 / clampedFps);
    for (let i = totalFrames - 1; i >= 0; i--) {
      video.currentTime = Math.max(0, (i / totalFrames) * duration);
      await new Promise<void>((res) => {
        video.onseeked = () => res();
      });
      ctx.drawImage(video, 0, 0, outW, outH);
      await new Promise((r) => setTimeout(r, stepMs));
      onProgress?.(Math.min(96, Math.round(((totalFrames - i) / totalFrames) * 96)));
    }
    recorder.stop();
    const blob = await done;
    onProgress?.(100);
    return {
      blob,
      filename: `${stripExt(file.name)}_reversed.webm`,
      originalSize: file.size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'video',
      summary: `Reversed ${totalFrames} video frames to WebM (${formatBytes(blob.size)}).`
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- 5. ADD MUSIC / REPLACE AUDIO IN VIDEO ---

export async function addOrReplaceVideoAudio(
  videoFile: File,
  audioFile: File,
  origVolumePct: number,
  musicVolumePct: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const { video, url: videoUrl } = await loadVideoEl(videoFile);
  const audioUrl = URL.createObjectURL(audioFile);
  const audioEl = document.createElement('audio');
  audioEl.src = audioUrl;
  audioEl.loop = true;

  await new Promise<void>((res, rej) => {
    audioEl.onloadedmetadata = () => res();
    audioEl.onerror = () => rej(new Error('Could not load audio track.'));
  });

  try {
    const outW = Math.min(1280, video.videoWidth);
    const outH = Math.round((video.videoHeight / video.videoWidth) * outW);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d')!;

    const audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();

    if (origVolumePct > 0) {
      try {
        const vSrc = audioCtx.createMediaElementSource(video);
        const vGain = audioCtx.createGain();
        vGain.gain.value = origVolumePct / 100;
        vSrc.connect(vGain).connect(dest);
      } catch {
        // Video has no audio track
      }
    } else {
      video.muted = true;
    }

    const aSrc = audioCtx.createMediaElementSource(audioEl);
    const aGain = audioCtx.createGain();
    aGain.gain.value = musicVolumePct / 100;
    aSrc.connect(aGain).connect(dest);

    const stream = new MediaStream([
      ...canvas.captureStream(30).getVideoTracks(),
      ...dest.stream.getAudioTracks()
    ]);

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<Blob>((res) => {
      recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
    });

    const duration = Math.max(0.2, video.duration || 5);
    video.currentTime = 0;
    audioEl.currentTime = 0;
    recorder.start();
    await Promise.all([video.play(), audioEl.play()]);

    let raf = 0;
    const loop = () => {
      if (video.paused || video.ended) {
        audioEl.pause();
        if (recorder.state === 'recording') recorder.stop();
        cancelAnimationFrame(raf);
        return;
      }
      ctx.drawImage(video, 0, 0, outW, outH);
      onProgress?.(Math.min(98, Math.round((video.currentTime / duration) * 98)));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const blob = await done;
    await audioCtx.close();
    onProgress?.(100);
    return {
      blob,
      filename: `${stripExt(videoFile.name)}_with_audio.webm`,
      originalSize: videoFile.size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'video',
      summary: `Mixed audio track into video (original ${origVolumePct}%, music ${musicVolumePct}%, ${formatBytes(blob.size)}).`
    };
  } finally {
    URL.revokeObjectURL(videoUrl);
    URL.revokeObjectURL(audioUrl);
  }
}

// --- 6. BATCH AUDIO CONVERTER ---

export async function convertAudioBatch(
  files: File[],
  format: 'mp3' | 'wav',
  kbps: number,
  sampleRate: number,
  channels: 'keep' | 'mono' | 'stereo',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload at least one audio file.');

  const convertOne = async (file: File) => {
    const decoded = await decodeAudio(file);
    const outChannels = channels === 'mono' ? 1 : channels === 'stereo' ? 2 : decoded.numberOfChannels;
    const targetRate = sampleRate > 0 ? sampleRate : decoded.sampleRate;
    const outLen = Math.max(1, Math.round((decoded.length / decoded.sampleRate) * targetRate));

    const off = new OfflineAudioContext(outChannels, outLen, targetRate);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start(0);
    const rendered = await off.startRendering();
    const { blob, ext } = await encodeAudio(rendered, format, kbps);
    return { blob, filename: `${stripExt(file.name)}.${ext}`, duration: rendered.duration };
  };

  if (files.length === 1) {
    onProgress?.(30);
    const res = await convertOne(files[0]);
    onProgress?.(100);
    return {
      blob: res.blob,
      filename: res.filename,
      originalSize: files[0].size,
      previewUrl: URL.createObjectURL(res.blob),
      previewType: 'audio',
      summary: `Converted to ${format.toUpperCase()} (${format === 'mp3' ? `${kbps} kbps, ` : ''}${res.duration.toFixed(1)}s, ${formatBytes(res.blob.size)}).`
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < files.length; i++) {
    const res = await convertOne(files[i]);
    zip.file(res.filename, res.blob);
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `converted_audio_${format}.zip`,
    summary: `Batch converted ${files.length} audio files to ${format.toUpperCase()} (${formatBytes(zipBlob.size)} ZIP).`
  };
}

// --- 7. AUDIO EQUALIZER, BASS BOOSTER & NOISE CLEANUP ---

export interface EqSettings {
  bass60: number; // -12 to +18 dB
  lowMid230: number;
  mid910: number;
  highMid3600: number;
  treble14000: number;
  highPassHz: number; // 0 = off, 80-150 removes rumble/AC hum
  compress: boolean;
  format: 'mp3' | 'wav';
}

export async function applyAudioEqAndCleanup(
  file: File,
  s: EqSettings,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  onProgress?.(15);
  const src = await decodeAudio(file);
  const off = new OfflineAudioContext(src.numberOfChannels, src.length, src.sampleRate);
  const source = off.createBufferSource();
  source.buffer = src;

  let currentNode: AudioNode = source;

  if (s.highPassHz > 0) {
    const hp = off.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = s.highPassHz;
    currentNode.connect(hp);
    currentNode = hp;
  }

  const bands: [BiquadFilterType, number, number][] = [
    ['lowshelf', 60, s.bass60],
    ['peaking', 230, s.lowMid230],
    ['peaking', 910, s.mid910],
    ['peaking', 3600, s.highMid3600],
    ['highshelf', 14000, s.treble14000]
  ];

  for (const [type, freq, gain] of bands) {
    const f = off.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = 1.1;
    f.gain.value = gain;
    currentNode.connect(f);
    currentNode = f;
  }

  if (s.compress) {
    const comp = off.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 24;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    currentNode.connect(comp);
    currentNode = comp;
  }

  currentNode.connect(off.destination);
  source.start(0);
  onProgress?.(55);
  const rendered = await off.startRendering();
  const { blob, ext } = await encodeAudio(rendered, s.format, 192);
  onProgress?.(100);

  return {
    blob,
    filename: `${stripExt(file.name)}_eq.${ext}`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'audio',
    summary: `Applied 5-band EQ${s.highPassHz > 0 ? ` + ${s.highPassHz}Hz rumble filter` : ''}${s.compress ? ' + leveling compressor' : ''} (${formatBytes(blob.size)} ${ext.toUpperCase()}).`
  };
}

// --- 8. REVERSE AUDIO, LOOPER & RINGTONE ---

export async function reverseOrLoopAudio(
  file: File,
  mode: 'reverse' | 'loop' | 'ringtone',
  loopCount: number,
  crossfadeSec: number,
  ringtoneStartSec: number,
  format: 'mp3' | 'wav',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  onProgress?.(20);
  const src = await decodeAudio(file);
  const chCount = src.numberOfChannels;
  const sr = src.sampleRate;

  let outBuf: AudioBuffer;
  let suffix: string = mode;

  if (mode === 'reverse') {
    const off = new OfflineAudioContext(chCount, src.length, sr);
    outBuf = off.createBuffer(chCount, src.length, sr);
    for (let ch = 0; ch < chCount; ch++) {
      const data = src.getChannelData(ch);
      const dst = outBuf.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        dst[i] = data[data.length - 1 - i];
      }
    }
  } else if (mode === 'ringtone') {
    const startSample = Math.min(src.length - 1, Math.max(0, Math.floor(ringtoneStartSec * sr)));
    const len = Math.min(src.length - startSample, Math.floor(30 * sr));
    const off = new OfflineAudioContext(chCount, Math.max(1, len), sr);
    outBuf = off.createBuffer(chCount, Math.max(1, len), sr);
    const fadeSamples = Math.min(Math.floor(len * 0.1), Math.floor(0.4 * sr));
    for (let ch = 0; ch < chCount; ch++) {
      const data = src.getChannelData(ch);
      const dst = outBuf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        let g = 1;
        if (i < fadeSamples) g = i / fadeSamples;
        else if (i > len - fadeSamples) g = (len - i) / fadeSamples;
        dst[i] = data[startSample + i] * g;
      }
    }
    suffix = 'ringtone_30s';
  } else {
    const loops = Math.max(2, Math.min(10, loopCount));
    const xf = Math.min(Math.floor(src.length / 4), Math.floor(crossfadeSec * sr));
    const totalLen = src.length * loops - xf * (loops - 1);
    const off = new OfflineAudioContext(chCount, totalLen, sr);
    outBuf = off.createBuffer(chCount, totalLen, sr);

    for (let ch = 0; ch < chCount; ch++) {
      const data = src.getChannelData(ch);
      const dst = outBuf.getChannelData(ch);
      let cursor = 0;
      for (let l = 0; l < loops; l++) {
        for (let i = 0; i < data.length; i++) {
          let val = data[i];
          if (l > 0 && xf > 0 && i < xf) {
            val *= i / xf;
          }
          if (l < loops - 1 && xf > 0 && i >= data.length - xf) {
            val *= (data.length - i) / xf;
          }
          dst[cursor + i] += val;
        }
        cursor += data.length - xf;
      }
    }
    suffix = `loop_${loops}x`;
  }

  onProgress?.(65);
  const { blob, ext } = await encodeAudio(outBuf, format, 192);
  onProgress?.(100);
  return {
    blob,
    filename: `${stripExt(file.name)}_${suffix}.${ext}`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'audio',
    summary: `Generated ${outBuf.duration.toFixed(1)}s ${ext.toUpperCase()} (${formatBytes(blob.size)}).`
  };
}

// --- 9. AUDIO TO VIDEO (AUDIOGRAM / VISUALIZER) ---

export async function createAudiogramVideo(
  audioFile: File,
  coverFile: File | null,
  options: {
    bgColor: string;
    accentColor: string;
    style: 'bars' | 'wave';
    aspect: '16:9' | '1:1' | '9:16';
    title: string;
  },
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const dims =
    options.aspect === '1:1' ? { w: 720, h: 720 } : options.aspect === '9:16' ? { w: 720, h: 1280 } : { w: 1280, h: 720 };
  const canvas = document.createElement('canvas');
  canvas.width = dims.w;
  canvas.height = dims.h;
  const ctx = canvas.getContext('2d')!;

  const coverImg = coverFile ? await loadImageFromFile(coverFile) : null;
  const audioUrl = URL.createObjectURL(audioFile);
  const audioEl = document.createElement('audio');
  audioEl.src = audioUrl;

  await new Promise<void>((res, rej) => {
    audioEl.onloadedmetadata = () => res();
    audioEl.onerror = () => rej(new Error('Could not load audio file.'));
  });

  try {
    const audioCtx = new AudioContext();
    const src = audioCtx.createMediaElementSource(audioEl);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    const dest = audioCtx.createMediaStreamDestination();
    src.connect(analyser);
    analyser.connect(dest);

    const stream = new MediaStream([
      ...canvas.captureStream(30).getVideoTracks(),
      ...dest.stream.getAudioTracks()
    ]);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_000_000 });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<Blob>((res) => {
      recorder.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
    });

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);
    const duration = Math.max(0.5, audioEl.duration || 5);

    recorder.start();
    await audioEl.play();

    let raf = 0;
    const draw = () => {
      if (audioEl.paused || audioEl.ended) {
        if (recorder.state === 'recording') recorder.stop();
        cancelAnimationFrame(raf);
        return;
      }

      ctx.fillStyle = options.bgColor;
      ctx.fillRect(0, 0, dims.w, dims.h);

      if (coverImg) {
        const scale = Math.max(dims.w / coverImg.naturalWidth, dims.h / coverImg.naturalHeight);
        const dw = coverImg.naturalWidth * scale;
        const dh = coverImg.naturalHeight * scale;
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.filter = 'blur(16px)';
        ctx.drawImage(coverImg, (dims.w - dw) / 2, (dims.h - dh) / 2, dw, dh);
        ctx.restore();

        // Centered sharp cover card
        const cardSize = Math.min(dims.w, dims.h) * 0.42;
        const cx = (dims.w - cardSize) / 2;
        const cy = dims.h * 0.16;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardSize, cardSize, 20);
        ctx.clip();
        const cs = Math.max(cardSize / coverImg.naturalWidth, cardSize / coverImg.naturalHeight);
        ctx.drawImage(
          coverImg,
          cx + (cardSize - coverImg.naturalWidth * cs) / 2,
          cy + (cardSize - coverImg.naturalHeight * cs) / 2,
          coverImg.naturalWidth * cs,
          coverImg.naturalHeight * cs
        );
        ctx.restore();
      }

      if (options.title.trim()) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 28px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(options.title.trim(), dims.w / 2, coverImg ? dims.h * 0.68 : dims.h * 0.35);
      }

      const vizY = coverImg ? dims.h * 0.8 : dims.h * 0.58;
      const vizW = dims.w * 0.76;
      const vizX = (dims.w - vizW) / 2;

      if (options.style === 'bars') {
        analyser.getByteFrequencyData(freqData);
        const barCount = 48;
        const barGap = 4;
        const barW = (vizW - barGap * (barCount - 1)) / barCount;
        ctx.fillStyle = options.accentColor;
        for (let i = 0; i < barCount; i++) {
          const v = freqData[i] / 255;
          const barH = Math.max(6, v * (dims.h * 0.22));
          ctx.beginPath();
          ctx.roundRect(vizX + i * (barW + barGap), vizY - barH / 2, barW, barH, 4);
          ctx.fill();
        }
      } else {
        analyser.getByteTimeDomainData(timeData);
        ctx.strokeStyle = options.accentColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        const slice = vizW / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const y = vizY + ((timeData[i] - 128) / 128) * (dims.h * 0.14);
          if (i === 0) ctx.moveTo(vizX, y);
          else ctx.lineTo(vizX + i * slice, y);
        }
        ctx.stroke();
      }

      onProgress?.(Math.min(98, Math.round((audioEl.currentTime / duration) * 98)));
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const blob = await done;
    await audioCtx.close();
    onProgress?.(100);
    return {
      blob,
      filename: `${stripExt(audioFile.name)}_audiogram.webm`,
      originalSize: audioFile.size,
      previewUrl: URL.createObjectURL(blob),
      previewType: 'video',
      summary: `Created ${dims.w}x${dims.h} audiogram video (${duration.toFixed(1)}s, ${formatBytes(blob.size)}).`
    };
  } finally {
    URL.revokeObjectURL(audioUrl);
  }
}

// --- 10. AI BLUR BACKGROUND & COLOR SPLASH ---

export async function applyAiBlurBackground(
  file: File,
  blurPx: number,
  colorSplash: boolean,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  onProgress?.(8);
  const origImg = await loadImageFromFile(file);
  const { removeBackground } = await import('@imgly/background-removal');
  const fgBlob = await removeBackground(file, {
    progress: (_k: string, current: number, total: number) => {
      if (total > 0) onProgress?.(Math.min(85, Math.max(12, Math.round((current / total) * 80))));
    }
  });
  const fgImg = await loadImageFromFile(new File([fgBlob], 'fg.png', { type: 'image/png' }));

  const c = document.createElement('canvas');
  c.width = origImg.naturalWidth;
  c.height = origImg.naturalHeight;
  const ctx = c.getContext('2d')!;

  // Draw blurred / desaturated background
  const filterParts: string[] = [];
  if (blurPx > 0) filterParts.push(`blur(${blurPx}px)`);
  if (colorSplash) filterParts.push('grayscale(100%)');
  ctx.filter = filterParts.join(' ') || 'none';
  // Slight overscan so blur edges stay clean
  const pad = Math.ceil(blurPx * 1.5);
  ctx.drawImage(origImg, -pad, -pad, c.width + pad * 2, c.height + pad * 2);

  // Composite sharp foreground subject on top
  ctx.filter = 'none';
  ctx.drawImage(fgImg, 0, 0, c.width, c.height);

  const blob = await canvasToBlob(c, 'image/png', 0.94);
  onProgress?.(100);
  return {
    blob,
    filename: `${stripExt(file.name)}_${colorSplash ? 'colorsplash' : 'portrait_blur'}.png`,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(blob),
    previewType: 'image',
    summary: `Applied local AI ${colorSplash ? 'color splash + ' : ''}background blur (${blurPx}px, ${formatBytes(blob.size)}).`
  };
}

// --- 11. SQUARE FIT & NO-CROP BORDER ---

export async function applySquareFitBatch(
  files: File[],
  aspect: '1:1' | '4:5' | '9:16' | '16:9',
  fillMode: 'blur' | 'solid' | 'polaroid',
  bgColor: string,
  paddingPct: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload at least one image.');
  const [aw, ah] = aspect.split(':').map(Number);
  const ratio = aw / ah;

  const fitOne = async (file: File) => {
    const img = await loadImageFromFile(file);
    const maxSide = Math.max(1080, Math.min(2400, Math.max(img.naturalWidth, img.naturalHeight)));
    const outW = ratio >= 1 ? maxSide : Math.round(maxSide * ratio);
    const outH = ratio >= 1 ? Math.round(maxSide / ratio) : maxSide;

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d')!;

    if (fillMode === 'blur') {
      const coverScale = Math.max(outW / img.naturalWidth, outH / img.naturalHeight);
      const bw = img.naturalWidth * coverScale;
      const bh = img.naturalHeight * coverScale;
      ctx.save();
      ctx.filter = 'blur(28px) brightness(0.92)';
      ctx.drawImage(img, (outW - bw) / 2 - 20, (outH - bh) / 2 - 20, bw + 40, bh + 40);
      ctx.restore();
    } else {
      ctx.fillStyle = fillMode === 'polaroid' ? '#ffffff' : bgColor;
      ctx.fillRect(0, 0, outW, outH);
    }

    const padX = Math.round((paddingPct / 100) * outW);
    const padTop = Math.round((paddingPct / 100) * outH);
    const padBottom = fillMode === 'polaroid' ? Math.round(outH * 0.16) : padTop;
    const availW = Math.max(32, outW - padX * 2);
    const availH = Math.max(32, outH - padTop - padBottom);
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const dw = Math.round(img.naturalWidth * scale);
    const dh = Math.round(img.naturalHeight * scale);
    const dx = Math.round((outW - dw) / 2);
    const dy = padTop + Math.round((availH - dh) / 2);

    if (fillMode === 'blur') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 24;
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    } else {
      ctx.drawImage(img, dx, dy, dw, dh);
    }

    const blob = await canvasToBlob(c, 'image/jpeg', 0.93);
    return { blob, filename: `${stripExt(file.name)}_${aspect.replace(':', 'x')}.jpg`, w: outW, h: outH };
  };

  if (files.length === 1) {
    const res = await fitOne(files[0]);
    onProgress?.(100);
    return {
      blob: res.blob,
      filename: res.filename,
      originalSize: files[0].size,
      previewUrl: URL.createObjectURL(res.blob),
      previewType: 'image',
      summary: `Fitted to ${aspect} (${res.w}x${res.h} px, ${fillMode} border, ${formatBytes(res.blob.size)}).`
    };
  }

  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    const res = await fitOne(files[i]);
    zip.file(res.filename, res.blob);
    if (i < 16) gallery.push({ url: URL.createObjectURL(res.blob), label: res.filename });
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `square_fit_${aspect.replace(':', 'x')}.zip`,
    gallery,
    summary: `Fitted ${files.length} images to ${aspect} (${formatBytes(zipBlob.size)} ZIP).`
  };
}

// --- 12. PHOTO GRID & INSTAGRAM SPLITTER ---

export async function splitPhotoGrid(
  file: File,
  rows: number,
  cols: number,
  format: 'png' | 'jpeg',
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  const img = await loadImageFromFile(file);
  const rCount = Math.max(1, Math.min(10, rows));
  const cCount = Math.max(1, Math.min(10, cols));
  const tileW = Math.floor(img.naturalWidth / cCount);
  const tileH = Math.floor(img.naturalHeight / rCount);
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpeg' ? 'jpg' : 'png';

  const zip = new JSZip();
  const gallery: { url: string; label: string }[] = [];
  const total = rCount * cCount;
  let idx = 0;

  for (let r = 0; r < rCount; r++) {
    for (let col = 0; col < cCount; col++) {
      idx++;
      const c = document.createElement('canvas');
      c.width = tileW;
      c.height = tileH;
      c.getContext('2d')!.drawImage(img, col * tileW, r * tileH, tileW, tileH, 0, 0, tileW, tileH);
      const b = await canvasToBlob(c, mime, 0.94);
      const name = `${stripExt(file.name)}_r${r + 1}_c${col + 1}.${ext}`;
      zip.file(name, b);
      gallery.push({ url: URL.createObjectURL(b), label: `Row ${r + 1}, Col ${col + 1}` });
      onProgress?.(Math.round((idx / total) * 90));
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `${stripExt(file.name)}_${cCount}x${rCount}_grid.zip`,
    gallery,
    summary: `Split photo into ${total} tiles (${cCount}x${rCount}, ${tileW}x${tileH} px each).`
  };
}

// --- 13. IMAGE DPI CONVERTER (PNG pHYs + JPEG JFIF APP0 PATCHER) ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function patchPngDpi(buffer: ArrayBuffer, dpi: number): Blob {
  const src = new Uint8Array(buffer);
  const ppm = Math.round(dpi / 0.0254); // pixels per meter

  // Build pHYs chunk (length 9, type 'pHYs', 4B x-ppm, 4B y-ppm, 1B unit=1 meter, 4B CRC)
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk[4] = 0x70; // p
  chunk[5] = 0x48; // H
  chunk[6] = 0x59; // Y
  chunk[7] = 0x73; // s
  dv.setUint32(8, ppm);
  dv.setUint32(12, ppm);
  chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));

  // Strip any existing pHYs chunk and insert right after IHDR
  const parts: Uint8Array[] = [src.subarray(0, 8)]; // PNG signature
  let offset = 8;
  let inserted = false;
  const srcDv = new DataView(buffer);

  while (offset + 8 <= src.length) {
    const len = srcDv.getUint32(offset);
    const type = String.fromCharCode(src[offset + 4], src[offset + 5], src[offset + 6], src[offset + 7]);
    const chunkEnd = offset + 12 + len;
    if (chunkEnd > src.length) break;

    if (type !== 'pHYs') {
      parts.push(src.subarray(offset, chunkEnd));
      if (type === 'IHDR' && !inserted) {
        parts.push(chunk);
        inserted = true;
      }
    }
    offset = chunkEnd;
  }

  return new Blob(parts as unknown as BlobPart[], { type: 'image/png' });
}

function patchJpegDpi(buffer: ArrayBuffer, dpi: number): Blob {
  const src = new Uint8Array(buffer);
  // Check existing JFIF APP0 marker at bytes 2..3 (0xFF 0xE0)
  if (
    src.length > 20 &&
    src[0] === 0xff &&
    src[1] === 0xd8 &&
    src[2] === 0xff &&
    src[3] === 0xe0 &&
    src[6] === 0x4a &&
    src[7] === 0x46 &&
    src[8] === 0x49 &&
    src[9] === 0x46
  ) {
    const copy = new Uint8Array(src);
    const dv = new DataView(copy.buffer);
    copy[13] = 1; // units: dots per inch
    dv.setUint16(14, dpi);
    dv.setUint16(16, dpi);
    return new Blob([copy], { type: 'image/jpeg' });
  }

  // Inject a fresh JFIF APP0 segment immediately after SOI (0xFF 0xD8)
  const app0 = new Uint8Array(18);
  const dv = new DataView(app0.buffer);
  app0[0] = 0xff;
  app0[1] = 0xe0;
  dv.setUint16(2, 16); // length
  app0[4] = 0x4a; // J
  app0[5] = 0x46; // F
  app0[6] = 0x49; // I
  app0[7] = 0x46; // F
  app0[8] = 0x00;
  app0[9] = 1; // v1.1
  app0[10] = 1;
  app0[11] = 1; // units: DPI
  dv.setUint16(12, dpi);
  dv.setUint16(14, dpi);
  app0[16] = 0;
  app0[17] = 0;

  return new Blob([src.subarray(0, 2), app0, src.subarray(2)], { type: 'image/jpeg' });
}

export async function changeImageDpiBatch(
  files: File[],
  dpi: number,
  onProgress?: (pct: number) => void
): Promise<MediaOutput> {
  if (files.length === 0) throw new Error('Upload a PNG or JPEG image.');
  const clampedDpi = Math.max(36, Math.min(2400, Math.round(dpi)));

  const processOne = async (file: File) => {
    const img = await loadImageFromFile(file);
    const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    let buf: ArrayBuffer;
    let ext: 'png' | 'jpg';

    if (isPng) {
      buf = await file.arrayBuffer();
      ext = 'png';
      const blob = patchPngDpi(buf, clampedDpi);
      return { blob, filename: `${stripExt(file.name)}_${clampedDpi}dpi.${ext}`, w: img.naturalWidth, h: img.naturalHeight };
    }

    // Re-encode non-JPEG/non-PNG via canvas to JPEG, or patch JPEG directly
    if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
      buf = await file.arrayBuffer();
    } else {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      buf = await (await canvasToBlob(c, 'image/jpeg', 0.95)).arrayBuffer();
    }
    ext = 'jpg';
    const blob = patchJpegDpi(buf, clampedDpi);
    return { blob, filename: `${stripExt(file.name)}_${clampedDpi}dpi.${ext}`, w: img.naturalWidth, h: img.naturalHeight };
  };

  if (files.length === 1) {
    const res = await processOne(files[0]);
    onProgress?.(100);
    const printInW = (res.w / clampedDpi).toFixed(2);
    const printInH = (res.h / clampedDpi).toFixed(2);
    return {
      blob: res.blob,
      filename: res.filename,
      originalSize: files[0].size,
      previewUrl: URL.createObjectURL(res.blob),
      previewType: 'image',
      summary: `Set metadata to ${clampedDpi} DPI (${res.w}x${res.h} px = ${printInW}" x ${printInH}" print size, ${formatBytes(res.blob.size)}).`
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < files.length; i++) {
    const res = await processOne(files[i]);
    zip.file(res.filename, res.blob);
    onProgress?.(Math.round(((i + 1) / files.length) * 90));
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `images_${clampedDpi}dpi.zip`,
    summary: `Updated DPI metadata to ${clampedDpi} DPI for ${files.length} images (${formatBytes(zipBlob.size)} ZIP).`
  };
}
