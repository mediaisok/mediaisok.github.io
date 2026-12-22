import React, { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Mic, Square } from 'lucide-react';
import { downloadBlob, formatBytes } from '../lib/mediaUtils';

interface AudioRecorderPanelProps {
  onChainOutput?: (blob: Blob, filename: string) => void;
}

export const AudioRecorderPanel: React.FC<AudioRecorderPanelProps> = ({ onChainOutput }) => {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [format, setFormat] = useState<'wav' | 'mp3'>('mp3');
  const [encoding, setEncoding] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; url: string; filename: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close();
    };
  }, []);

  const startRecording = async () => {
    setError('');
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      const drawWave = () => {
        const c = canvasRef.current;
        if (!c) return;
        const ctx = c.getContext('2d')!;
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteTimeDomainData(data);

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#6366f1';
        ctx.beginPath();
        const slice = c.width / data.length;
        for (let i = 0; i < data.length; i++) {
          const y = (data[i] / 128.0) * (c.height / 2);
          if (i === 0) ctx.moveTo(0, y);
          else ctx.lineTo(i * slice, y);
        }
        ctx.stroke();
        rafRef.current = requestAnimationFrame(drawWave);
      };
      rafRef.current = requestAnimationFrame(drawWave);

      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        setEncoding(true);
        try {
          const rawBlob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
          const rawBuf = await rawBlob.arrayBuffer();
          const decodeCtx = new AudioContext();
          const audioBuf = await decodeCtx.decodeAudioData(rawBuf);
          await decodeCtx.close();

          let outBlob: Blob;
          let ext: 'wav' | 'mp3' = format;
          if (format === 'mp3') {
            const { audioBufferToMp3Blob } = await import('../lib/advancedEncoders');
            outBlob = await audioBufferToMp3Blob(audioBuf);
          } else {
            const { audioBufferToWavBlob } = await import('../lib/engines/videoAudioEngine');
            outBlob = audioBufferToWavBlob(audioBuf);
          }
          const filename = `recording_${Date.now()}.${ext}`;
          setResult({ blob: outBlob, url: URL.createObjectURL(outBlob), filename });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to encode recording.');
        } finally {
          setEncoding(false);
        }
      };

      mr.start();
      setRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Microphone permission denied or unavailable.');
    }
  };

  const stopRecording = () => {
    cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    mediaRecorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close();
    setRecording(false);
  };

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="space-y-5 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!recording ? (
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Mic className="h-3.5 w-3.5" /> Start Recording
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
            >
              <Square className="h-3.5 w-3.5" /> Stop ({mins}:{secs})
            </button>
          )}

          <select
            value={format}
            disabled={recording}
            onChange={(e) => setFormat(e.target.value as 'wav' | 'mp3')}
            className="rounded-lg border border-zinc-300 bg-transparent px-2.5 py-2 text-xs dark:border-zinc-700"
          >
            <option value="mp3">Export MP3</option>
            <option value="wav">Export WAV</option>
          </select>
        </div>

        <span className="font-mono text-xs text-zinc-500">
          {recording ? `Recording ${mins}:${secs}` : encoding ? 'Encoding...' : 'Ready'}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={800}
        height={120}
        className="h-28 w-full rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800"
      />

      {encoding && (
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Encoding {format.toUpperCase()}...
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-zinc-50 p-4 dark:border-emerald-900/40 dark:bg-zinc-950">
          <audio src={result.url} controls className="w-full" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs text-zinc-500">
              {result.filename} ({formatBytes(result.blob.size)})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadBlob(result.blob, result.filename)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </button>
              {onChainOutput && (
                <button
                  type="button"
                  onClick={() => onChainOutput(result.blob, result.filename)}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-zinc-900 dark:border-zinc-700"
                >
                  Trim / Fade Audio
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
