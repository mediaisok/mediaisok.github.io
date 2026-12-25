import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Download, FlipHorizontal, Square, Video } from 'lucide-react';
import { canvasToBlob, downloadBlob, formatBytes } from '../lib/mediaUtils';

const FILTERS = [
  { id: 'none', label: 'Normal', css: 'none' },
  { id: 'bw', label: 'B&W', css: 'grayscale(100%) contrast(115%)' },
  { id: 'sepia', label: 'Warm', css: 'sepia(55%) contrast(105%)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(155%) contrast(108%)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(190deg) saturate(110%)' },
  { id: 'invert', label: 'Invert', css: 'invert(100%)' }
];

interface WebcamBoothPanelProps {
  onChainOutput?: (blob: Blob, filename: string) => void;
}

export const WebcamBoothPanel: React.FC<WebcamBoothPanelProps> = ({ onChainOutput }) => {
  const [active, setActive] = useState(false);
  const [mirror, setMirror] = useState(true);
  const [filterId, setFilterId] = useState('none');
  const [timerSec, setTimerSec] = useState<0 | 3 | 5>(0);
  const [countdown, setCountdown] = useState(0);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [snapshot, setSnapshot] = useState<{ blob: Blob; url: string } | null>(null);
  const [videoOut, setVideoOut] = useState<{ blob: Blob; url: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recTimerRef = useRef<number | null>(null);

  const activeFilter = FILTERS.find((f) => f.id === filterId)?.css || 'none';

  const stopCamera = () => {
    if (recTimerRef.current) window.clearInterval(recTimerRef.current);
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActive(false);
    setRecording(false);
  };

  useEffect(() => {
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      streamRef.current = stream;
      setActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 30);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Camera access denied or unavailable.');
    }
  };

  const captureNow = async () => {
    const v = videoRef.current;
    if (!v || v.videoWidth === 0) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d')!;
    if (activeFilter !== 'none') ctx.filter = activeFilter;
    if (mirror) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const blob = await canvasToBlob(c, 'image/png');
    setSnapshot({ blob, url: URL.createObjectURL(blob) });
  };

  const handlePhotoClick = () => {
    if (timerSec === 0) {
      captureNow();
      return;
    }
    let left = timerSec;
    setCountdown(left);
    const id = window.setInterval(() => {
      left--;
      setCountdown(left);
      if (left <= 0) {
        window.clearInterval(id);
        captureNow();
      }
    }, 1000);
  };

  const toggleRecord = () => {
    if (!streamRef.current) return;
    if (recording) {
      recorderRef.current?.stop();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      setRecording(false);
      return;
    }
    setVideoOut(null);
    const chunks: BlobPart[] = [];
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const mr = new MediaRecorder(streamRef.current, { mimeType: mime });
    recorderRef.current = mr;
    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      setVideoOut({ blob, url: URL.createObjectURL(blob) });
    };
    mr.start();
    setRecording(true);
    setElapsed(0);
    recTimerRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-2">
          {!active ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
            >
              <Camera className="h-3.5 w-3.5" /> Start Webcam
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handlePhotoClick}
                disabled={countdown > 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Camera className="h-3.5 w-3.5" /> Take Photo {timerSec > 0 ? `(${timerSec}s)` : ''}
              </button>
              <button
                type="button"
                onClick={toggleRecord}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-medium text-white ${
                  recording ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {recording ? <Square className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
                {recording ? `Stop (${elapsed}s)` : 'Record Video'}
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-zinc-500 hover:border-rose-500 hover:text-rose-600 dark:border-zinc-700"
              >
                Turn Off
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMirror((m) => !m)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 ${
              mirror ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-zinc-200 dark:border-zinc-700'
            }`}
          >
            <FlipHorizontal className="h-3.5 w-3.5" /> Mirror
          </button>
          <select
            value={timerSec}
            onChange={(e) => setTimerSec(Number(e.target.value) as 0 | 3 | 5)}
            className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700"
          >
            <option value={0}>No Timer</option>
            <option value={3}>3s Timer</option>
            <option value={5}>5s Timer</option>
          </select>
          <select
            value={filterId}
            onChange={(e) => setFilterId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700"
          >
            {FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                Filter: {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </p>
      )}

      <div className="relative flex min-h-80 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
        {active ? (
          <video
            ref={videoRef}
            muted
            playsInline
            className="max-h-[460px] w-full object-contain"
            style={{
              transform: mirror ? 'scaleX(-1)' : undefined,
              filter: activeFilter
            }}
          />
        ) : (
          <p className="text-xs text-zinc-500">Click "Start Webcam" to test your camera or take local photos/videos.</p>
        )}
        {countdown > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-7xl font-bold text-white">
            {countdown}
          </div>
        )}
      </div>

      {(snapshot || videoOut) && (
        <div className="grid gap-4 md:grid-cols-2">
          {snapshot && (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
              <p className="font-semibold">Latest Photo ({formatBytes(snapshot.blob.size)})</p>
              <img src={snapshot.url} alt="Webcam snapshot" className="max-h-56 w-full rounded-lg object-contain" />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadBlob(snapshot.blob, `webcam_${Date.now()}.png`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Download PNG
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!navigator.clipboard?.write) return;
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': snapshot.blob })]);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1400);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-700"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                {onChainOutput && (
                  <button
                    type="button"
                    onClick={() => onChainOutput(snapshot.blob, `webcam_${Date.now()}.png`)}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-700"
                  >
                    Circle Crop
                  </button>
                )}
              </div>
            </div>
          )}

          {videoOut && (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
              <p className="font-semibold">Recorded Video ({formatBytes(videoOut.blob.size)})</p>
              <video src={videoOut.url} controls className="max-h-56 w-full rounded-lg bg-black" />
              <button
                type="button"
                onClick={() => downloadBlob(videoOut.blob, `webcam_${Date.now()}.webm`)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white"
              >
                <Download className="h-3.5 w-3.5" /> Download WebM
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
