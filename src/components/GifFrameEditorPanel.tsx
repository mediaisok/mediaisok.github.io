import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  Upload
} from 'lucide-react';
import {
  decodeGifToFrames,
  downloadBlob,
  encodeFramesToGifBlobAsync,
  formatBytes,
  isGifFile,
  loadImageFromFile,
  type MediaFrame
} from '../lib/mediaUtils';

interface EditableFrame {
  id: string;
  canvas: HTMLCanvasElement;
  thumbUrl: string;
  delay: number;
  enabled: boolean;
}

interface GifFrameEditorPanelProps {
  initialFiles?: File[];
  onChainOutput?: (blob: Blob, filename: string) => void;
}

export const GifFrameEditorPanel: React.FC<GifFrameEditorPanelProps> = ({
  initialFiles,
  onChainOutput
}) => {
  const [frames, setFrames] = useState<EditableFrame[]>([]);
  const [globalDelay, setGlobalDelay] = useState(100);
  const [exportFmt, setExportFmt] = useState<'gif' | 'apng'>('gif');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; url: string; filename: string } | null>(null);

  const loadFiles = async (incoming: File[]) => {
    if (incoming.length === 0) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const next: EditableFrame[] = [];
      for (const f of incoming) {
        if (isGifFile(f)) {
          const decoded = await decodeGifToFrames(f);
          decoded.frames.forEach((fr, idx) => {
            next.push({
              id: `${Date.now()}-${idx}-${Math.random()}`,
              canvas: fr.canvas,
              thumbUrl: fr.canvas.toDataURL('image/png'),
              delay: fr.delay,
              enabled: true
            });
          });
        } else if (f.type.startsWith('image/')) {
          const img = await loadImageFromFile(f);
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          c.getContext('2d')!.drawImage(img, 0, 0);
          next.push({
            id: `${Date.now()}-${Math.random()}`,
            canvas: c,
            thumbUrl: c.toDataURL('image/png'),
            delay: globalDelay,
            enabled: true
          });
        }
      }
      if (next.length === 0) throw new Error('Upload a GIF or one or more images.');
      setFrames((prev) => (prev.length > 0 ? [...prev, ...next] : next));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to decode frames.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      loadFiles(initialFiles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles]);

  const moveFrame = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= frames.length) return;
    const copy = [...frames];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setFrames(copy);
  };

  const duplicateFrame = (idx: number) => {
    const src = frames[idx];
    const c = document.createElement('canvas');
    c.width = src.canvas.width;
    c.height = src.canvas.height;
    c.getContext('2d')!.drawImage(src.canvas, 0, 0);
    const clone: EditableFrame = {
      id: `${Date.now()}-dup-${Math.random()}`,
      canvas: c,
      thumbUrl: src.thumbUrl,
      delay: src.delay,
      enabled: true
    };
    const copy = [...frames];
    copy.splice(idx + 1, 0, clone);
    setFrames(copy);
  };

  const applyGlobalDelay = () => {
    setFrames((prev) => prev.map((f) => ({ ...f, delay: Math.max(20, globalDelay) })));
  };

  const handleExport = async () => {
    const active = frames.filter((f) => f.enabled);
    if (active.length === 0) {
      setError('Enable at least one frame to export.');
      return;
    }
    setExporting(true);
    setProgress(5);
    setError('');
    try {
      const w = active[0].canvas.width;
      const h = active[0].canvas.height;
      const normalized: MediaFrame[] = active.map((f) => {
        if (f.canvas.width === w && f.canvas.height === h) {
          return { canvas: f.canvas, delay: f.delay };
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(f.canvas, 0, 0, w, h);
        return { canvas: c, delay: f.delay };
      });

      let blob: Blob;
      let filename: string;
      if (exportFmt === 'apng') {
        const { encodeFramesToApngBlob } = await import('../lib/advancedEncoders');
        blob = await encodeFramesToApngBlob(normalized, 0, setProgress);
        filename = 'edited_frames.png';
      } else {
        blob = await encodeFramesToGifBlobAsync(normalized, { onProgress: setProgress });
        filename = 'edited_frames.gif';
      }
      setResult({ blob, url: URL.createObjectURL(blob), filename });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const activeCount = frames.filter((f) => f.enabled).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
          <Upload className="h-3.5 w-3.5" />
          {frames.length ? 'Add GIF / Images' : 'Upload GIF or Images'}
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) loadFiles(Array.from(e.target.files));
              e.target.value = '';
            }}
          />
        </label>

        {frames.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500">
              {activeCount}/{frames.length} active
            </span>
            <input
              type="number"
              min={20}
              max={5000}
              step={10}
              value={globalDelay}
              onChange={(e) => setGlobalDelay(Number(e.target.value))}
              className="w-20 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 font-mono text-xs dark:border-zinc-700"
            />
            <button
              type="button"
              onClick={applyGlobalDelay}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 hover:border-zinc-900 dark:border-zinc-700"
            >
              Set All (ms)
            </button>
            <select
              value={exportFmt}
              onChange={(e) => setExportFmt(e.target.value as 'gif' | 'apng')}
              className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"
            >
              <option value="gif">Export GIF</option>
              <option value="apng">Export APNG</option>
            </select>
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {exporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {exporting ? `${progress}%` : 'Build Animation'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFrames([]);
                setResult(null);
              }}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 text-zinc-500 hover:border-rose-500 hover:text-rose-600 dark:border-zinc-700"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Decoding frames...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/40 dark:bg-zinc-900/60">
          <div className="flex items-center gap-4">
            <img src={result.url} alt="Edited animation" className="h-20 w-20 rounded-lg border border-zinc-200 object-contain dark:border-zinc-800" />
            <div>
              <p className="text-sm font-semibold">{result.filename}</p>
              <p className="font-mono text-xs text-zinc-500">{formatBytes(result.blob.size)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadBlob(result.blob, result.filename)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </button>
            {onChainOutput && (
              <button
                type="button"
                onClick={() => onChainOutput(result.blob, result.filename)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium hover:border-zinc-900 dark:border-zinc-700"
              >
                Optimize Output
              </button>
            )}
          </div>
        </div>
      )}

      {frames.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {frames.map((frame, idx) => (
            <div
              key={frame.id}
              className={`rounded-xl border bg-white p-2.5 transition dark:bg-zinc-900/60 ${
                frame.enabled
                  ? 'border-zinc-200 dark:border-zinc-800'
                  : 'border-dashed border-zinc-300 opacity-45 dark:border-zinc-700'
              }`}
            >
              <div className="mb-2 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>#{idx + 1}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => moveFrame(idx, -1)}
                    disabled={idx === 0}
                    className="rounded p-0.5 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                    title="Move left"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveFrame(idx, 1)}
                    disabled={idx === frames.length - 1}
                    className="rounded p-0.5 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                    title="Move right"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <img
                src={frame.thumbUrl}
                alt={`Frame ${idx + 1}`}
                className="mb-2 h-24 w-full rounded-lg bg-zinc-100 object-contain dark:bg-zinc-950"
              />
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={20}
                    max={5000}
                    step={10}
                    value={frame.delay}
                    onChange={(e) => {
                      const val = Math.max(20, Number(e.target.value));
                      setFrames((prev) => prev.map((f, i) => (i === idx ? { ...f, delay: val } : f)));
                    }}
                    className="w-14 rounded border border-zinc-300 bg-transparent px-1.5 py-0.5 font-mono text-[11px] dark:border-zinc-700"
                  />
                  <span className="text-[10px] text-zinc-400">ms</span>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setFrames((prev) => prev.map((f, i) => (i === idx ? { ...f, enabled: !f.enabled } : f)))
                    }
                    className="rounded p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    title={frame.enabled ? 'Skip frame' : 'Include frame'}
                  >
                    {frame.enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateFrame(idx)}
                    className="rounded p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    title="Duplicate frame"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFrames((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1 text-zinc-400 hover:text-rose-600"
                    title="Delete frame"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
