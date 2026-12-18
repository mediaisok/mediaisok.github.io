import React, { useRef, useState } from 'react';
import { Monitor, Square, Download, Film } from 'lucide-react';
import { downloadBlob, formatBytes } from '../lib/mediaUtils';
import { videoToGif } from '../lib/engines/gifEngine';

export const ScreenRecorderPanel: React.FC = () => {
  const [recording, setRecording] = useState(false);
  const [webmBlob, setWebmBlob] = useState<Blob | null>(null);
  const [webmUrl, setWebmUrl] = useState('');
  const [converting, setConverting] = useState(false);
  const [gifBlob, setGifBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const startRecording = async () => {
    setError('');
    setWebmBlob(null);
    setGifBlob(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setWebmBlob(blob);
        setWebmUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
      };

      stream.getVideoTracks()[0].onended = () => {
        if (recorder.state === 'recording') recorder.stop();
      };

      recorder.start();
      setRecording(true);
    } catch {
      setError('Screen capture was cancelled or denied.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const convertToGif = async () => {
    if (!webmBlob) return;
    setConverting(true);
    setError('');
    try {
      const file = new File([webmBlob], 'recording.webm', { type: 'video/webm' });
      const res = await videoToGif(file, 0, 10, 10, 640);
      if (res.blob) setGifBlob(res.blob);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'GIF conversion failed.');
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex flex-wrap items-center gap-3">
        {!recording ? (
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
          >
            <Monitor className="h-4 w-4" /> Start Screen Recording
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-rose-700"
          >
            <Square className="h-4 w-4" /> Stop Recording
          </button>
        )}
        {recording && (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-rose-600">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" /> Recording...
          </span>
        )}
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      {webmUrl && webmBlob && (
        <div className="space-y-3 pt-2">
          <video src={webmUrl} controls className="max-h-[420px] w-full rounded-lg border border-zinc-200 bg-black dark:border-zinc-800" />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadBlob(webmBlob, 'screen_recording.webm')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" /> Download WebM ({formatBytes(webmBlob.size)})
            </button>
            <button
              type="button"
              disabled={converting}
              onClick={convertToGif}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium hover:border-zinc-900 disabled:opacity-40 dark:border-zinc-700"
            >
              <Film className="h-3.5 w-3.5" />
              {converting ? 'Converting to GIF...' : 'Convert to Animated GIF'}
            </button>
            {gifBlob && (
              <button
                type="button"
                onClick={() => downloadBlob(gifBlob, 'screen_recording.gif')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" /> Download GIF ({formatBytes(gifBlob.size)})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
