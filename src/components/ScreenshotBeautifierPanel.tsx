import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Upload } from 'lucide-react';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../lib/mediaUtils';

const BG_PRESETS = [
  { id: 'zinc', label: 'Minimal Zinc', colors: ['#f4f4f5', '#e4e4e7'] },
  { id: 'dark', label: 'Obsidian', colors: ['#18181b', '#09090b'] },
  { id: 'indigo', label: 'Indigo Dusk', colors: ['#4f46e5', '#1e1b4b'] },
  { id: 'ocean', label: 'Ocean', colors: ['#0ea5e9', '#1d4ed8'] },
  { id: 'sunset', label: 'Sunset', colors: ['#f97316', '#db2777'] },
  { id: 'emerald', label: 'Mint', colors: ['#10b981', '#0f766e'] }
];

interface ScreenshotBeautifierPanelProps {
  initialFiles?: File[];
  onChainOutput?: (blob: Blob, filename: string) => void;
}

export const ScreenshotBeautifierPanel: React.FC<ScreenshotBeautifierPanelProps> = ({
  initialFiles,
  onChainOutput
}) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [bgId, setBgId] = useState('indigo');
  const [padding, setPadding] = useState(64);
  const [radius, setRadius] = useState(14);
  const [shadow, setShadow] = useState(32);
  const [windowBar, setWindowBar] = useState<'none' | 'macos' | 'minimal'>('macos');
  const [title, setTitle] = useState('mediaisok.arjunramphal.dev');
  const [aspect, setAspect] = useState<'auto' | '16:9' | '4:3' | '1:1'>('auto');
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadFile = async (f: File) => {
    const loaded = await loadImageFromFile(f);
    setImg(loaded);
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) loadFile(initialFiles[0]);
  }, [initialFiles]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
      const f = item?.getAsFile();
      if (f) loadFile(f);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !img) return;
    const barH = windowBar === 'none' ? 0 : 38;
    const innerW = img.naturalWidth;
    const innerH = img.naturalHeight + barH;

    let outW = innerW + padding * 2;
    let outH = innerH + padding * 2;
    if (aspect !== 'auto') {
      const [aw, ah] = aspect.split(':').map(Number);
      const targetRatio = aw / ah;
      if (outW / outH < targetRatio) outW = Math.round(outH * targetRatio);
      else outH = Math.round(outW / targetRatio);
    }

    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d')!;

    const preset = BG_PRESETS.find((p) => p.id === bgId) || BG_PRESETS[0];
    const grad = ctx.createLinearGradient(0, 0, outW, outH);
    grad.addColorStop(0, preset.colors[0]);
    grad.addColorStop(1, preset.colors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);

    const x = Math.round((outW - innerW) / 2);
    const y = Math.round((outH - innerH) / 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = shadow;
    ctx.shadowOffsetY = Math.round(shadow * 0.4);
    ctx.fillStyle = windowBar === 'none' ? 'transparent' : '#18181b';
    ctx.beginPath();
    ctx.roundRect(x, y, innerW, innerH, radius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, innerW, innerH, radius);
    ctx.clip();

    if (windowBar !== 'none') {
      ctx.fillStyle = windowBar === 'macos' ? '#27272a' : '#f4f4f5';
      ctx.fillRect(x, y, innerW, barH);

      if (windowBar === 'macos') {
        const dots = ['#ef4444', '#f59e0b', '#22c55e'];
        dots.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x + 20 + i * 20, y + barH / 2, 6, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (title.trim()) {
        ctx.fillStyle = windowBar === 'macos' ? '#a1a1aa' : '#52525b';
        ctx.font = '500 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, x + innerW / 2, y + barH / 2);
      }
    }

    ctx.drawImage(img, x, y + barH, img.naturalWidth, img.naturalHeight);
    ctx.restore();
  }, [img, bgId, padding, radius, shadow, windowBar, title, aspect]);

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    downloadBlob(blob, 'beautified_screenshot.png');
  };

  const handleCopy = async () => {
    if (!canvasRef.current || !navigator.clipboard?.write) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleChain = async () => {
    if (!canvasRef.current || !onChainOutput) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    onChainOutput(blob, 'beautified_screenshot.png');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> {img ? 'Change Screenshot' : 'Upload or Paste (Ctrl+V)'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(f);
                e.target.value = '';
              }}
            />
          </label>
          {img && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-zinc-900 dark:border-zinc-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy PNG'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" /> Download PNG
              </button>
              {onChainOutput && (
                <button
                  type="button"
                  onClick={handleChain}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-zinc-900 dark:border-zinc-700"
                >
                  Compress
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex min-h-64 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          {img ? (
            <canvas ref={canvasRef} className="max-h-[460px] max-w-full rounded-lg object-contain" />
          ) : (
            <p className="text-xs text-zinc-400">Upload a screenshot or press Ctrl+V to paste from clipboard.</p>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div>
          <p className="mb-2 text-xs font-medium text-zinc-500">Background</p>
          <div className="grid grid-cols-3 gap-2">
            {BG_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setBgId(p.id)}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                  bgId === p.id
                    ? 'border-indigo-600 ring-1 ring-indigo-600'
                    : 'border-zinc-200 dark:border-zinc-700'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full"
                  style={{ background: `linear-gradient(135deg, ${p.colors[0]}, ${p.colors[1]})` }}
                />
                <span className="truncate">{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-zinc-500">Padding ({padding}px)</span>
            <input type="range" min={0} max={180} value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Radius ({radius}px)</span>
            <input type="range" min={0} max={40} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Shadow ({shadow}px)</span>
            <input type="range" min={0} max={80} value={shadow} onChange={(e) => setShadow(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Aspect Ratio</span>
            <select
              value={aspect}
              onChange={(e) => setAspect(e.target.value as 'auto' | '16:9' | '4:3' | '1:1')}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
            >
              <option value="auto">Auto</option>
              <option value="16:9">16:9 (Widescreen)</option>
              <option value="4:3">4:3</option>
              <option value="1:1">1:1 (Square)</option>
            </select>
          </label>
        </div>

        <div className="space-y-2 text-xs">
          <p className="font-medium text-zinc-500">Window Frame</p>
          <div className="flex gap-2">
            {(['none', 'macos', 'minimal'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setWindowBar(m)}
                className={`rounded-lg px-3 py-1.5 capitalize ${
                  windowBar === m
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border border-zinc-200 dark:border-zinc-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          {windowBar !== 'none' && (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Window title"
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-xs dark:border-zinc-700"
            />
          )}
        </div>
      </div>
    </div>
  );
};
