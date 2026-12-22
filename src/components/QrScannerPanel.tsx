import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, ExternalLink, StopCircle, Upload } from 'lucide-react';
import { loadImageFromFile } from '../lib/mediaUtils';

interface ScanResult {
  format: string;
  value: string;
}

interface BarcodeDetectorLike {
  detect: (src: ImageBitmapSource) => Promise<{ format: string; rawValue: string }[]>;
}

export const QrScannerPanel: React.FC<{ initialFiles?: File[] }> = ({ initialFiles }) => {
  const [results, setResults] = useState<ScanResult[]>([]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const decodeCanvas = async (canvas: HTMLCanvasElement): Promise<ScanResult[]> => {
    const found: ScanResult[] = [];
    const DetectorCtor = (window as unknown as { BarcodeDetector?: new () => BarcodeDetectorLike }).BarcodeDetector;

    if (DetectorCtor) {
      try {
        const detector = new DetectorCtor();
        const codes = await detector.detect(canvas);
        for (const c of codes) {
          if (c.rawValue) found.push({ format: c.format.toUpperCase(), value: c.rawValue });
        }
      } catch {
        // fallback to jsQR below
      }
    }

    if (found.length === 0) {
      const jsQR = (await import('jsqr')).default;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qr = jsQR(imgData.data, imgData.width, imgData.height);
      if (qr?.data) {
        found.push({ format: 'QR_CODE', value: qr.data });
      }
    }

    return found;
  };

  const scanFile = async (file: File) => {
    setError('');
    setResults([]);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    try {
      const img = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      const found = await decodeCanvas(c);
      if (found.length === 0) {
        setError('No QR code or barcode detected in this image.');
      } else {
        setResults(found);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to scan image.');
    }
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      scanFile(initialFiles[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
      const f = item?.getAsFile();
      if (f) scanFile(f);
    };
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('paste', onPaste);
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopCamera = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const startCamera = async () => {
    setError('');
    setResults([]);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      streamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 30);

      timerRef.current = window.setInterval(async () => {
        const v = videoRef.current;
        if (!v || v.videoWidth === 0) return;
        const c = document.createElement('canvas');
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext('2d')!.drawImage(v, 0, 0);
        const found = await decodeCanvas(c);
        if (found.length > 0) {
          setResults(found);
          stopCamera();
        }
      }, 350);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Camera permission denied or unavailable.');
    }
  };

  const copy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopied(val);
    setTimeout(() => setCopied(''), 1400);
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> Upload Image (or Ctrl+V)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) scanFile(f);
                e.target.value = '';
              }}
            />
          </label>
          {!cameraOn ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium hover:border-zinc-900 dark:border-zinc-700"
            >
              <Camera className="h-3.5 w-3.5" /> Scan with Webcam
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white"
            >
              <StopCircle className="h-3.5 w-3.5" /> Stop Camera
            </button>
          )}
        </div>

        {cameraOn && (
          <video ref={videoRef} muted playsInline className="max-h-72 w-full rounded-lg border border-zinc-200 bg-black object-contain dark:border-zinc-800" />
        )}

        {!cameraOn && previewUrl && (
          <img src={previewUrl} alt="Scanned input" className="max-h-72 w-full rounded-lg border border-zinc-200 object-contain dark:border-zinc-800" />
        )}

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <p className="text-xs font-medium text-zinc-500">Decoded Output</p>
        {results.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-400 dark:border-zinc-800">
            Upload, paste, or point your camera at a QR code or barcode.
          </div>
        ) : (
          results.map((r, i) => {
            const isUrl = /^https?:\/\//i.test(r.value);
            return (
              <div key={`${r.value}-${i}`} className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                    {r.format}
                  </span>
                  <div className="flex items-center gap-1">
                    {isUrl && (
                      <a
                        href={r.value}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => copy(r.value)}
                      className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-xs dark:border-zinc-700"
                    >
                      {copied === r.value ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      Copy
                    </button>
                  </div>
                </div>
                <p className="break-all font-mono text-xs text-zinc-800 dark:text-zinc-200">{r.value}</p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
