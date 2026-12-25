import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, RotateCcw, Upload } from 'lucide-react';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../lib/mediaUtils';

type ShapeType = 'circle' | 'squircle' | 'rounded' | 'hexagon' | 'star';

interface CircleCropPanelProps {
  initialFiles?: File[];
  onChainOutput?: (blob: Blob, filename: string) => void;
}

function traceShape(ctx: CanvasRenderingContext2D, shape: ShapeType, cx: number, cy: number, r: number) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.35);
  } else if (shape === 'squircle') {
    const k = r * 0.82;
    ctx.moveTo(cx, cy - r);
    ctx.bezierCurveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy);
    ctx.bezierCurveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r);
    ctx.bezierCurveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy);
    ctx.bezierCurveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r);
  } else if (shape === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    const spikes = 5;
    const innerR = r * 0.48;
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? r : innerR;
      const a = (Math.PI / spikes) * i - Math.PI / 2;
      const x = cx + rad * Math.cos(a);
      const y = cy + rad * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

export const CircleCropPanel: React.FC<CircleCropPanelProps> = ({ initialFiles, onChainOutput }) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [shape, setShape] = useState<ShapeType>('circle');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [outSize, setOutSize] = useState(512);
  const [ringWidth, setRingWidth] = useState(0);
  const [ringColor1, setRingColor1] = useState('#4f46e5');
  const [ringColor2, setRingColor2] = useState('#ec4899');
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const loadFile = async (f: File) => {
    const loaded = await loadImageFromFile(f);
    setImg(loaded);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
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
    c.width = outSize;
    c.height = outSize;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, outSize, outSize);

    const cx = outSize / 2;
    const cy = outSize / 2;
    const outerR = outSize / 2 - 2;
    const innerR = Math.max(16, outerR - ringWidth);

    if (ringWidth > 0) {
      ctx.save();
      traceShape(ctx, shape, cx, cy, outerR);
      const grad = ctx.createLinearGradient(0, 0, outSize, outSize);
      grad.addColorStop(0, ringColor1);
      grad.addColorStop(1, ringColor2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    traceShape(ctx, shape, cx, cy, innerR);
    ctx.clip();

    const baseScale = Math.max((innerR * 2) / img.naturalWidth, (innerR * 2) / img.naturalHeight);
    const dw = img.naturalWidth * baseScale * zoom;
    const dh = img.naturalHeight * baseScale * zoom;
    ctx.drawImage(img, cx - dw / 2 + offsetX, cy - dh / 2 + offsetY, dw, dh);
    ctx.restore();
  }, [img, shape, zoom, offsetX, offsetY, outSize, ringWidth, ringColor1, ringColor2]);

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    downloadBlob(blob, `${shape}_avatar_${outSize}px.png`);
  };

  const handleCopy = async () => {
    if (!canvasRef.current || !navigator.clipboard?.write) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const handleChain = async () => {
    if (!canvasRef.current || !onChainOutput) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    onChainOutput(blob, `${shape}_avatar.png`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> {img ? 'Change Photo' : 'Upload or Paste (Ctrl+V)'}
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

        <div
          className="flex min-h-80 items-center justify-center rounded-xl border border-zinc-200 p-6 dark:border-zinc-800"
          style={{
            backgroundImage:
              'linear-gradient(45deg, rgba(161,161,170,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(161,161,170,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(161,161,170,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(161,161,170,0.16) 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0'
          }}
        >
          {img ? (
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current || !canvasRef.current) return;
                const rect = canvasRef.current.getBoundingClientRect();
                const scale = outSize / rect.width;
                setOffsetX(dragRef.current.ox + (e.clientX - dragRef.current.x) * scale);
                setOffsetY(dragRef.current.oy + (e.clientY - dragRef.current.y) * scale);
              }}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              className="h-72 w-72 cursor-grab active:cursor-grabbing"
            />
          ) : (
            <p className="text-xs text-zinc-500">Upload a photo or press Ctrl+V. Drag inside the shape to reposition.</p>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 text-xs lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div>
          <p className="mb-2 font-medium text-zinc-500">Mask Shape</p>
          <div className="grid grid-cols-3 gap-1.5">
            {(['circle', 'squircle', 'rounded', 'hexagon', 'star'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setShape(s)}
                className={`rounded-lg px-2.5 py-1.5 capitalize transition ${
                  shape === s
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border border-zinc-200 dark:border-zinc-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-zinc-500">
            <span>Zoom ({Math.round(zoom * 100)}%)</span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffsetX(0);
                setOffsetY(0);
              }}
              className="inline-flex items-center gap-1 text-[11px] hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
          <input type="range" min={0.5} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" />
        </div>

        <div>
          <label className="mb-1 block text-zinc-500">Output Resolution</label>
          <select
            value={outSize}
            onChange={(e) => setOutSize(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value={256}>256 x 256 px (Discord / Icon)</option>
            <option value={512}>512 x 512 px (Standard Avatar)</option>
            <option value={1024}>1024 x 1024 px (HD Profile)</option>
          </select>
        </div>

        <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <label className="block text-zinc-500">Profile Ring Border ({ringWidth}px)</label>
          <input type="range" min={0} max={48} value={ringWidth} onChange={(e) => setRingWidth(Number(e.target.value))} className="w-full" />
          {ringWidth > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-zinc-500">Start Color</span>
                <input type="color" value={ringColor1} onChange={(e) => setRingColor1(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">End Color</span>
                <input type="color" value={ringColor2} onChange={(e) => setRingColor2(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
