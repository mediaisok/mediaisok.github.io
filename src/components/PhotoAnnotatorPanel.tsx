import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Trash2, Undo2, Upload } from 'lucide-react';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../lib/mediaUtils';

type DrawTool = 'arrow' | 'rect' | 'ellipse' | 'pen' | 'highlight' | 'step' | 'text';

interface AnnotationItem {
  tool: DrawTool;
  color: string;
  size: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  points?: { x: number; y: number }[];
  label?: string;
}

interface PhotoAnnotatorPanelProps {
  initialFiles?: File[];
  onChainOutput?: (blob: Blob, filename: string) => void;
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) {
  const headLen = Math.max(14, size * 4);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

export const PhotoAnnotatorPanel: React.FC<PhotoAnnotatorPanelProps> = ({ initialFiles, onChainOutput }) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [tool, setTool] = useState<DrawTool>('arrow');
  const [color, setColor] = useState('#ef4444');
  const [size, setSize] = useState(5);
  const [textInput, setTextInput] = useState('Look here');
  const [items, setItems] = useState<AnnotationItem[]>([]);
  const [draft, setDraft] = useState<AnnotationItem | null>(null);
  const [stepCount, setStepCount] = useState(1);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadFile = async (f: File) => {
    const loaded = await loadImageFromFile(f);
    setImg(loaded);
    setItems([]);
    setStepCount(1);
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) loadFile(initialFiles[0]);
  }, [initialFiles]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
      const f = item?.getAsFile();
      if (f) loadFile(f);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const renderItem = (ctx: CanvasRenderingContext2D, it: AnnotationItem) => {
    ctx.save();
    ctx.strokeStyle = it.color;
    ctx.fillStyle = it.color;
    ctx.lineWidth = it.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (it.tool === 'arrow') {
      drawArrow(ctx, it.x1, it.y1, it.x2, it.y2, it.size);
    } else if (it.tool === 'rect') {
      ctx.strokeRect(it.x1, it.y1, it.x2 - it.x1, it.y2 - it.y1);
    } else if (it.tool === 'ellipse') {
      const cx = (it.x1 + it.x2) / 2;
      const cy = (it.y1 + it.y2) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.abs(it.x2 - it.x1) / 2, Math.abs(it.y2 - it.y1) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if ((it.tool === 'pen' || it.tool === 'highlight') && it.points && it.points.length > 1) {
      if (it.tool === 'highlight') {
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = it.size * 4;
      }
      ctx.beginPath();
      ctx.moveTo(it.points[0].x, it.points[0].y);
      for (let i = 1; i < it.points.length; i++) ctx.lineTo(it.points[i].x, it.points[i].y);
      ctx.stroke();
    } else if (it.tool === 'step') {
      const r = Math.max(16, it.size * 3.2);
      ctx.beginPath();
      ctx.arc(it.x1, it.y1, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(r * 1.1)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.label || '1', it.x1, it.y1 + 1);
    } else if (it.tool === 'text') {
      const fs = Math.max(18, it.size * 5);
      ctx.font = `700 ${fs}px Inter, system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, fs / 8);
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(it.label || '', it.x1, it.y1);
      ctx.fillText(it.label || '', it.x1, it.y1);
    }
    ctx.restore();
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !img) return;
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    for (const it of items) renderItem(ctx, it);
    if (draft) renderItem(ctx, draft);
  }, [img, items, draft]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!img || !canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCoords(e);
    const scaleFactor = Math.max(1, canvasRef.current.width / 800);
    const scaledSize = Math.round(size * scaleFactor);

    if (tool === 'step') {
      setItems((prev) => [...prev, { tool: 'step', color, size: scaledSize, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, label: String(stepCount) }]);
      setStepCount((n) => n + 1);
      return;
    }
    if (tool === 'text') {
      if (!textInput.trim()) return;
      setItems((prev) => [...prev, { tool: 'text', color, size: scaledSize, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, label: textInput.trim() }]);
      return;
    }
    setDraft({
      tool,
      color,
      size: scaledSize,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      points: tool === 'pen' || tool === 'highlight' ? [pt] : undefined
    });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const pt = getCoords(e);
    setDraft((prev) => {
      if (!prev) return null;
      if (prev.points) return { ...prev, x2: pt.x, y2: pt.y, points: [...prev.points, pt] };
      return { ...prev, x2: pt.x, y2: pt.y };
    });
  };

  const onPointerUp = () => {
    if (!draft) return;
    setItems((prev) => [...prev, draft]);
    setDraft(null);
  };

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png');
    downloadBlob(blob, 'annotated_image.png');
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
    onChainOutput(blob, 'annotated_image.png');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> {img ? 'Replace' : 'Upload / Ctrl+V'}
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
          {(
            [
              ['arrow', 'Arrow'],
              ['rect', 'Box'],
              ['ellipse', 'Circle'],
              ['pen', 'Pen'],
              ['highlight', 'Highlight'],
              ['step', `Step #${stepCount}`],
              ['text', 'Text']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                tool === id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-zinc-200 hover:border-zinc-900 dark:border-zinc-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-zinc-300" />
          <input type="range" min={2} max={14} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-20" title="Stroke width" />
          {tool === 'text' && (
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Callout text"
              className="w-32 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
            />
          )}
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => setItems((prev) => prev.slice(0, -1))}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 disabled:opacity-35 dark:border-zinc-700"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => {
              setItems([]);
              setStepCount(1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-rose-600 disabled:opacity-35 dark:border-zinc-700"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
          {img && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" /> PNG
              </button>
              {onChainOutput && (
                <button
                  type="button"
                  onClick={handleChain}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-700"
                >
                  Beautify
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex min-h-80 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
        {img ? (
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className="max-h-[540px] max-w-full cursor-crosshair rounded border border-zinc-200 object-contain shadow-xs dark:border-zinc-800"
          />
        ) : (
          <p className="text-xs text-zinc-400">Upload a screenshot or press Ctrl+V to start drawing annotations.</p>
        )}
      </div>
    </div>
  );
};
