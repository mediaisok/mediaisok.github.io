import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, Upload } from 'lucide-react';
import { downloadBlob, stripExt } from '../lib/mediaUtils';

interface WhisperChunk {
  timestamp: [number, number | null];
  text: string;
}

function formatSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const ms = Math.round((rem - whole) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

async function decodeTo16kMono(file: File): Promise<Float32Array> {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const raw = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(raw);
    const len = Math.ceil(decoded.duration * 16000);
    const off = new OfflineAudioContext(1, Math.max(1, len), 16000);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start(0);
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  } finally {
    await ctx.close();
  }
}

export const WhisperTranscribePanel: React.FC<{ initialFiles?: File[] }> = ({ initialFiles }) => {
  const [file, setFile] = useState<File | null>(null);
  const [modelId, setModelId] = useState<'Xenova/whisper-tiny.en' | 'Xenova/whisper-tiny'>('Xenova/whisper-tiny.en');
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [srtOutput, setSrtOutput] = useState('');
  const [viewMode, setViewMode] = useState<'text' | 'srt'>('text');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) setFile(initialFiles[0]);
  }, [initialFiles]);

  const runTranscribe = async () => {
    if (!file) return;
    setRunning(true);
    setError('');
    setProgress(5);
    setStatus('Decoding audio to 16kHz...');
    try {
      const audioFloat = await decodeTo16kMono(file);
      setProgress(15);
      setStatus('Loading local Whisper AI model (cached after first run)...');

      const { pipeline } = await import('@huggingface/transformers');
      const transcriber = await pipeline('automatic-speech-recognition', modelId, {
        progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
          if (info.status) setStatus(`${info.status}${info.file ? `: ${info.file}` : ''}`);
          if (typeof info.progress === 'number') {
            setProgress(Math.min(85, Math.max(15, Math.round(15 + info.progress * 0.65))));
          }
        }
      });

      setStatus('Transcribing locally in browser...');
      setProgress(88);
      const output = (await transcriber(audioFloat, {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true
      })) as { text: string; chunks?: WhisperChunk[] };

      setTranscript((output.text || '').trim());
      if (output.chunks && output.chunks.length > 0) {
        const srt = output.chunks
          .map((ch, idx) => {
            const start = ch.timestamp[0] ?? 0;
            const end = ch.timestamp[1] ?? start + 2;
            return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${ch.text.trim()}`;
          })
          .join('\n\n');
        setSrtOutput(srt);
      } else {
        setSrtOutput(`1\n00:00:00,000 --> 00:00:10,000\n${(output.text || '').trim()}`);
      }
      setProgress(100);
      setStatus('Done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Local Whisper transcription failed.');
    } finally {
      setRunning(false);
    }
  };

  const activeText = viewMode === 'srt' ? srtOutput : transcript;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> {file ? file.name : 'Upload Audio / Video'}
            <input
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setError('');
                e.target.value = '';
              }}
            />
          </label>

          <select
            value={modelId}
            disabled={running}
            onChange={(e) => setModelId(e.target.value as typeof modelId)}
            className="rounded-lg border border-zinc-300 bg-transparent px-2.5 py-2 dark:border-zinc-700"
          >
            <option value="Xenova/whisper-tiny.en">Whisper Tiny (English, Fastest)</option>
            <option value="Xenova/whisper-tiny">Whisper Tiny (Multilingual)</option>
          </select>
        </div>

        <p className="rounded-lg bg-zinc-50 p-3 text-[11px] text-zinc-500 dark:bg-zinc-950">
          Runs Whisper entirely in your browser via WebAssembly/ONNX. The ~40 MB model is downloaded once and cached locally; your audio never leaves your device.
        </p>

        <button
          type="button"
          disabled={!file || running}
          onClick={runTranscribe}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          {running && <Loader2 className="h-4 w-4 animate-spin" />}
          {running ? `Transcribing (${progress}%)` : 'Transcribe Locally'}
        </button>

        {running && (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="truncate font-mono text-[11px] text-zinc-500">{status}</p>
          </div>
        )}

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('text')}
              className={`rounded-lg px-2.5 py-1 font-medium ${
                viewMode === 'text' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'border border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Plain Text
            </button>
            <button
              type="button"
              onClick={() => setViewMode('srt')}
              className={`rounded-lg px-2.5 py-1 font-medium ${
                viewMode === 'srt' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'border border-zinc-200 dark:border-zinc-700'
              }`}
            >
              SRT Subtitles
            </button>
          </div>

          {activeText && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(activeText);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 dark:border-zinc-700"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    new Blob([activeText], { type: 'text/plain' }),
                    `${file ? stripExt(file.name) : 'transcript'}.${viewMode === 'srt' ? 'srt' : 'txt'}`
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 dark:border-zinc-700"
              >
                <Download className="h-3 w-3" /> .{viewMode === 'srt' ? 'srt' : 'txt'}
              </button>
            </div>
          )}
        </div>

        <textarea
          value={activeText}
          onChange={(e) => (viewMode === 'srt' ? setSrtOutput(e.target.value) : setTranscript(e.target.value))}
          rows={13}
          placeholder="Transcript or SRT subtitles will appear here..."
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950"
        />
      </div>
    </div>
  );
};
