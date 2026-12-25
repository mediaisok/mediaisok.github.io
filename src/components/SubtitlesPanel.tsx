import React, { useState } from 'react';
import { Check, Copy, Download, Loader2, Upload } from 'lucide-react';
import { downloadBlob, formatBytes, stripExt } from '../lib/mediaUtils';

interface SubCue {
  start: number;
  end: number;
  text: string;
}

function parseTimestamp(str: string): number {
  const clean = str.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(clean) || 0;
}

function formatTs(sec: number, sep: ',' | '.'): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const ms = Math.round((rem - whole) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}${sep}${String(ms).padStart(3, '0')}`;
}

function parseSubtitles(raw: string): SubCue[] {
  const blocks = raw.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/i, '').trim().split(/\n\n+/);
  const cues: SubCue[] = [];
  for (const blk of blocks) {
    const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [a, b] = lines[arrowIdx].split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const text = lines.slice(arrowIdx + 1).join('\n');
    if (text) cues.push({ start: parseTimestamp(a), end: parseTimestamp(b), text });
  }
  return cues;
}

function toSrt(cues: SubCue[]): string {
  return cues.map((c, i) => `${i + 1}\n${formatTs(c.start, ',')} --> ${formatTs(c.end, ',')}\n${c.text}`).join('\n\n');
}

function toVtt(cues: SubCue[]): string {
  return `WEBVTT\n\n${cues.map((c) => `${formatTs(c.start, '.')} --> ${formatTs(c.end, '.')}\n${c.text}`).join('\n\n')}`;
}

export const SubtitlesPanel: React.FC = () => {
  const [subText, setSubText] = useState(
    '1\n00:00:00,500 --> 00:00:03,000\nWelcome to mediaisok.\n\n2\n00:00:03,200 --> 00:00:06,000\nSubtitles edited and burned 100% locally.'
  );
  const [shiftSec, setShiftSec] = useState(0.5);
  const [copied, setCopied] = useState(false);

  // Hardsub burner state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [fontSize, setFontSize] = useState(28);
  const [subColor, setSubColor] = useState('#ffffff');
  const [burning, setBurning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [burnedOut, setBurnedOut] = useState<{ blob: Blob; url: string; filename: string } | null>(null);

  const cues = parseSubtitles(subText);

  const handleShift = (delta: number) => {
    const shifted = cues.map((c) => ({
      ...c,
      start: Math.max(0, c.start + delta),
      end: Math.max(0.1, c.end + delta)
    }));
    setSubText(toSrt(shifted));
  };

  const handleLoadSubFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSubText(await f.text());
    e.target.value = '';
  };

  const burnSubtitles = async () => {
    if (!videoFile) {
      setError('Upload a video file first to burn subtitles.');
      return;
    }
    if (cues.length === 0) {
      setError('Add at least one valid SRT/VTT cue first.');
      return;
    }
    setBurning(true);
    setProgress(5);
    setError('');
    setBurnedOut(null);

    const url = URL.createObjectURL(videoFile);
    const video = document.createElement('video');
    video.src = url;
    video.playsInline = true;

    try {
      await new Promise<void>((res, rej) => {
        video.onloadedmetadata = () => res();
        video.onerror = () => rej(new Error('Could not decode video.'));
      });

      const outW = Math.min(1280, video.videoWidth);
      const outH = Math.round((video.videoHeight / video.videoWidth) * outW);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d')!;

      const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks()]);
      let audioCtx: AudioContext | null = null;
      try {
        audioCtx = new AudioContext();
        const src = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        src.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch {
        // Silent video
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

      const duration = Math.max(0.5, video.duration || 5);
      video.currentTime = 0;
      recorder.start();
      await video.play();

      let raf = 0;
      const draw = () => {
        if (video.paused || video.ended) {
          if (recorder.state === 'recording') recorder.stop();
          cancelAnimationFrame(raf);
          return;
        }
        ctx.drawImage(video, 0, 0, outW, outH);
        const t = video.currentTime;
        const activeCue = cues.find((c) => t >= c.start && t <= c.end);
        if (activeCue) {
          const lines = activeCue.text.split('\n');
          const fs = Math.round((outW / 720) * fontSize);
          const lineH = Math.round(fs * 1.25);
          ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';

          const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
          const boxH = lines.length * lineH + 14;
          const boxY = outH - boxH - Math.round(outH * 0.06);
          ctx.fillStyle = 'rgba(0,0,0,0.68)';
          ctx.beginPath();
          ctx.roundRect((outW - maxW) / 2 - 14, boxY, maxW + 28, boxH, 8);
          ctx.fill();

          ctx.fillStyle = subColor;
          lines.forEach((ln, idx) => {
            ctx.fillText(ln, outW / 2, boxY + 8 + lineH * (idx + 1) - 4);
          });
        }
        setProgress(Math.min(98, Math.round((t / duration) * 98)));
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);

      const blob = await done;
      await audioCtx?.close();
      setProgress(100);
      setBurnedOut({
        blob,
        url: URL.createObjectURL(blob),
        filename: `${stripExt(videoFile.name)}_subtitled.webm`
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Subtitle burning failed.');
    } finally {
      URL.revokeObjectURL(url);
      setBurning(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
              <Upload className="h-3.5 w-3.5" /> Load .SRT / .VTT
              <input type="file" accept=".srt,.vtt,text/plain" className="hidden" onChange={handleLoadSubFile} />
            </label>
            <span className="font-mono text-zinc-500">{cues.length} cues</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => downloadBlob(new Blob([toSrt(cues)], { type: 'text/plain' }), 'subtitles.srt')}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 hover:border-zinc-900 dark:border-zinc-700"
            >
              Export .SRT
            </button>
            <button
              type="button"
              onClick={() => downloadBlob(new Blob([toVtt(cues)], { type: 'text/vtt' }), 'subtitles.vtt')}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 hover:border-zinc-900 dark:border-zinc-700"
            >
              Export .VTT
            </button>
            <button
              type="button"
              onClick={() => {
                const plain = cues.map((c) => c.text).join('\n');
                navigator.clipboard.writeText(plain);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 dark:border-zinc-700"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              Copy Plain Text
            </button>
          </div>
        </div>

        <textarea
          value={subText}
          onChange={(e) => setSubText(e.target.value)}
          rows={13}
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950"
        />

        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-3 text-xs dark:border-zinc-800">
          <span className="text-zinc-500">Sync timing shift (sec):</span>
          <input
            type="number"
            step="0.1"
            value={shiftSec}
            onChange={(e) => setShiftSec(Number(e.target.value))}
            className="w-20 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 font-mono dark:border-zinc-700"
          />
          <button
            type="button"
            onClick={() => handleShift(Math.abs(shiftSec))}
            className="rounded-lg border border-zinc-200 px-2.5 py-1 hover:border-zinc-900 dark:border-zinc-700"
          >
            Delay (+{Math.abs(shiftSec)}s)
          </button>
          <button
            type="button"
            onClick={() => handleShift(-Math.abs(shiftSec))}
            className="rounded-lg border border-zinc-200 px-2.5 py-1 hover:border-zinc-900 dark:border-zinc-700"
          >
            Earlier (-{Math.abs(shiftSec)}s)
          </button>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 text-xs lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <p className="font-semibold text-zinc-800 dark:text-zinc-200">Burn Hardsubs onto Video</p>
        <input
          type="file"
          accept="video/*"
          onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
          className="w-full text-xs text-zinc-500 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:text-white dark:file:bg-zinc-100 dark:file:text-zinc-900"
        />

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Font Size ({fontSize}px)</span>
            <input type="range" min={16} max={54} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Text Color</span>
            <input type="color" value={subColor} onChange={(e) => setSubColor(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
          </label>
        </div>

        <button
          type="button"
          disabled={!videoFile || burning}
          onClick={burnSubtitles}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          {burning && <Loader2 className="h-4 w-4 animate-spin" />}
          {burning ? `Burning Subtitles (${progress}%)` : 'Burn Subtitles into Video'}
        </button>

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </p>
        )}

        {burnedOut && (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-zinc-50 p-3 dark:border-emerald-900/40 dark:bg-zinc-950">
            <video src={burnedOut.url} controls className="max-h-56 w-full rounded bg-black" />
            <button
              type="button"
              onClick={() => downloadBlob(burnedOut.blob, burnedOut.filename)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download {burnedOut.filename} ({formatBytes(burnedOut.blob.size)})
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
