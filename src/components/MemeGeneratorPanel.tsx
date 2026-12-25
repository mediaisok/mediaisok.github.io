import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Loader2, Upload } from 'lucide-react';
import {
  canvasToBlob,
  downloadBlob,
  finalizeProcessedFrames,
  isGifFile,
  loadImageFromFile,
  loadMediaFrames,
  stripExt,
  type MediaFrame
} from '../lib/mediaUtils';

interface MemeGeneratorPanelProps {
  initialFiles?: File[];
  onChainOutput?: (blob: Blob, filename: string) => void;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawMemeOnCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  w: number,
  h: number,
  opts: {
    style: 'classic' | 'modern';
    topText: string;
    bottomText: string;
    fontSizePct: number;
    color: string;
    uppercase: boolean;
    stroke: boolean;
  }
): HTMLCanvasElement {
  const topStr = opts.uppercase ? opts.topText.toUpperCase() : opts.topText;
  const botStr = opts.uppercase ? opts.bottomText.toUpperCase() : opts.bottomText;
  const fontSize = Math.max(18, Math.round((w * opts.fontSizePct) / 100));
  const lineH = Math.round(fontSize * 1.18);

  const c = document.createElement('canvas');
  if (opts.style === 'modern') {
    const tmpCtx = c.getContext('2d')!;
    tmpCtx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    const lines = topStr.trim() ? wrapLines(tmpCtx, topStr, w - 36) : [];
    const barH = lines.length > 0 ? lines.length * lineH + 32 : 0;
    c.width = w;
    c.height = h + barH;
    const ctx = c.getContext('2d')!;
    if (barH > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillStyle = '#111827';
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        ctx.fillText(ln, w / 2, 16 + lineH * (i + 0.5));
      });
    }
    ctx.drawImage(source, 0, barH, w, h);
    return c;
  }

  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, 0, 0, w, h);
  ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = opts.color;
  ctx.strokeStyle = '#000000';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));

  if (topStr.trim()) {
    const lines = wrapLines(ctx, topStr, w - 24);
    ctx.textBaseline = 'top';
    lines.forEach((ln, i) => {
      const y = 14 + i * lineH;
      if (opts.stroke) ctx.strokeText(ln, w / 2, y);
      ctx.fillText(ln, w / 2, y);
    });
  }

  if (botStr.trim()) {
    const lines = wrapLines(ctx, botStr, w - 24);
    ctx.textBaseline = 'bottom';
    lines.forEach((ln, i) => {
      const y = h - 14 - (lines.length - 1 - i) * lineH;
      if (opts.stroke) ctx.strokeText(ln, w / 2, y);
      ctx.fillText(ln, w / 2, y);
    });
  }
  return c;
}

export const MemeGeneratorPanel: React.FC<MemeGeneratorPanelProps> = ({ initialFiles, onChainOutput }) => {
  const [file, setFile] = useState<File | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [style, setStyle] = useState<'classic' | 'modern'>('classic');
  const [topText, setTopText] = useState('WHEN IT RUNS 100% LOCALLY');
  const [bottomText, setBottomText] = useState('ZERO UPLOADS. ZERO WATERMARKS.');
  const [fontSizePct, setFontSizePct] = useState(8);
  const [color, setColor] = useState('#ffffff');
  const [uppercase, setUppercase] = useState(true);
  const [stroke, setStroke] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const loadFile = async (f: File) => {
    setFile(f);
    const loaded = await loadImageFromFile(f);
    setImg(loaded);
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

  useEffect(() => {
    const out = previewCanvasRef.current;
    if (!out || !img) return;
    const rendered = drawMemeOnCanvas(img, img.naturalWidth, img.naturalHeight, {
      style,
      topText,
      bottomText,
      fontSizePct,
      color,
      uppercase,
      stroke
    });
    out.width = rendered.width;
    out.height = rendered.height;
    out.getContext('2d')!.drawImage(rendered, 0, 0);
  }, [img, style, topText, bottomText, fontSizePct, color, uppercase, stroke]);

  const buildOutputBlob = async (): Promise<{ blob: Blob; filename: string }> => {
    if (!file || !img) throw new Error('Upload an image or GIF first.');
    if (isGifFile(file)) {
      const { frames, isAnimated } = await loadMediaFrames(file);
      const outFrames: MediaFrame[] = frames.map((fr) => ({
        canvas: drawMemeOnCanvas(fr.canvas, fr.canvas.width, fr.canvas.height, {
          style,
          topText,
          bottomText,
          fontSizePct,
          color,
          uppercase,
          stroke
        }),
        delay: fr.delay
      }));
      const res = await finalizeProcessedFrames(outFrames, isAnimated, stripExt(file.name), 'meme', file.size);
      return { blob: res.blob, filename: res.filename };
    }
    const blob = await canvasToBlob(previewCanvasRef.current!, 'image/png');
    return { blob, filename: `${stripExt(file.name)}_meme.png` };
  };

  const handleDownload = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await buildOutputBlob();
      downloadBlob(blob, filename);
    } finally {
      setExporting(false);
    }
  };

  const handleCopy = async () => {
    if (!previewCanvasRef.current || !navigator.clipboard?.write) return;
    const blob = await canvasToBlob(previewCanvasRef.current, 'image/png');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const handleChain = async () => {
    if (!onChainOutput) return;
    setExporting(true);
    try {
      const { blob, filename } = await buildOutputBlob();
      onChainOutput(blob, filename);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> {img ? 'Change Image / GIF' : 'Upload Image/GIF or Ctrl+V'}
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
                disabled={exporting}
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {file && isGifFile(file) ? 'Download GIF' : 'Download PNG'}
              </button>
              {onChainOutput && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleChain}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-zinc-900 dark:border-zinc-700"
                >
                  Optimize
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex min-h-72 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          {img ? (
            <canvas ref={previewCanvasRef} className="max-h-[480px] max-w-full rounded object-contain" />
          ) : (
            <p className="text-xs text-zinc-400">Upload any photo or animated GIF (or press Ctrl+V) to create a meme.</p>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 text-xs lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div>
          <p className="mb-2 font-medium text-zinc-500">Layout Style</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStyle('classic')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                style === 'classic' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'border border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Classic Top / Bottom
            </button>
            <button
              type="button"
              onClick={() => setStyle('modern')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                style === 'modern' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'border border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Modern Top White Bar
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-zinc-500">{style === 'modern' ? 'Caption Text' : 'Top Text'}</label>
          <input
            type="text"
            value={topText}
            onChange={(e) => setTopText(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          />
        </div>

        {style === 'classic' && (
          <div>
            <label className="mb-1 block text-zinc-500">Bottom Text</label>
            <input
              type="text"
              value={bottomText}
              onChange={(e) => setBottomText(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-zinc-500">Font Scale ({fontSizePct}% of width)</label>
          <input type="range" min={4} max={15} value={fontSizePct} onChange={(e) => setFontSizePct(Number(e.target.value))} className="w-full" />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {style === 'classic' && (
            <>
              <label className="flex items-center gap-2">
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-10 cursor-pointer rounded" />
                Text Color
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={stroke} onChange={(e) => setStroke(e.target.checked)} />
                Black Outline
              </label>
            </>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
            ALL CAPS
          </label>
        </div>
      </div>
    </div>
  );
};
