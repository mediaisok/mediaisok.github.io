import React, { useRef, useState } from 'react';
import { Copy, Check } from 'lucide-react';

function hexToRgbValues(hex: string) {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return { r, g, b };
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r: number, g: number, b: number) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function relativeLuminance(r: number, g: number, b: number) {
  const conv = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * conv(r) + 0.7152 * conv(g) + 0.0722 * conv(b);
}

function contrastRatio(hexA: string, hexB: string) {
  const a = hexToRgbValues(hexA);
  const b = hexToRgbValues(hexB);
  const la = relativeLuminance(a.r, a.g, a.b);
  const lb = relativeLuminance(b.r, b.g, b.b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function extractDominantPalette(canvas: HTMLCanvasElement, count = 6): string[] {
  const sample = document.createElement('canvas');
  const maxDim = 96;
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  sample.width = Math.max(1, Math.round(canvas.width * scale));
  sample.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = sample.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
  const data = ctx.getImageData(0, 0, sample.width, sample.height).data;

  // Quantize pixels into 5-bit buckets and sort by frequency, then deduplicate close colors
  const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const qr = data[i] >> 4;
    const qg = data[i + 1] >> 4;
    const qb = data[i + 2] >> 4;
    const key = `${qr}-${qg}-${qb}`;
    const entry = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    entry.r += data[i];
    entry.g += data[i + 1];
    entry.b += data[i + 2];
    entry.n++;
    buckets.set(key, entry);
  }

  const sorted = Array.from(buckets.values())
    .map((e) => ({ r: e.r / e.n, g: e.g / e.n, b: e.b / e.n, n: e.n }))
    .sort((a, b) => b.n - a.n);

  const chosen: { r: number; g: number; b: number }[] = [];
  for (const c of sorted) {
    if (chosen.every((p) => Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) > 42)) {
      chosen.push(c);
      if (chosen.length >= count) break;
    }
  }
  return chosen.map((c) => rgbToHex(c.r, c.g, c.b).toUpperCase());
}

export const ColorPickerPanel: React.FC = () => {
  const [hex, setHex] = useState('#4f46e5');
  const [bgHex, setBgHex] = useState('#ffffff');
  const [copied, setCopied] = useState('');
  const [imgSrc, setImgSrc] = useState('');
  const [palette, setPalette] = useState<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { r, g, b } = hexToRgbValues(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const ratio = contrastRatio(hex, bgHex);

  const formats = [
    ['HEX', hex.toUpperCase()],
    ['RGB', `rgb(${r}, ${g}, ${b})`],
    ['HSL', `hsl(${h}, ${s}%, ${l}%)`]
  ];

  const copy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopied(val);
    setTimeout(() => setCopied(''), 1400);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current;
      if (!c) return;
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      setPalette(extractDominantPalette(c, 6));
    };
    img.src = url;
  };

  const pickFromCanvas = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * c.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * c.height);
    const px = c.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, 1, 1).data;
    setHex(rgbToHex(px[0], px[1], px[2]));
  };

  const cssVarsSnippet = `:root {\n${palette.map((c, i) => `  --color-${i + 1}: ${c};`).join('\n')}\n}`;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center gap-4">
            <input
              type="color"
              value={hex}
              onChange={(e) => setHex(e.target.value)}
              className="h-16 w-20 cursor-pointer rounded-lg border border-zinc-300"
            />
            <div className="space-y-1">
              <p className="text-xs text-zinc-500">Foreground / Selected Color</p>
              <input
                type="text"
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                className="w-32 rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1 font-mono text-sm dark:border-zinc-700"
              />
            </div>
          </div>

          <div className="space-y-2">
            {formats.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
              >
                <span className="text-zinc-500">{label}</span>
                <span className="text-zinc-900 dark:text-zinc-100">{value}</span>
                <button
                  type="button"
                  onClick={() => copy(value)}
                  className="rounded p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {copied === value ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">WCAG Contrast Checker</p>
              <span className="font-mono text-xs font-semibold">{ratio.toFixed(2)}:1</span>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-zinc-500">
                Background:
                <input
                  type="color"
                  value={bgHex}
                  onChange={(e) => setBgHex(e.target.value)}
                  className="h-7 w-10 cursor-pointer rounded border border-zinc-300"
                />
                <span className="font-mono">{bgHex.toUpperCase()}</span>
              </label>
            </div>
            <div
              className="rounded-lg border border-zinc-200 px-3 py-2.5 text-sm font-medium dark:border-zinc-800"
              style={{ color: hex, backgroundColor: bgHex }}
            >
              Sample readable text preview
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              <span className={`rounded px-2 py-0.5 ${ratio >= 4.5 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'}`}>
                AA Normal: {ratio >= 4.5 ? 'PASS' : 'FAIL'}
              </span>
              <span className={`rounded px-2 py-0.5 ${ratio >= 3 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'}`}>
                AA Large: {ratio >= 3 ? 'PASS' : 'FAIL'}
              </span>
              <span className={`rounded px-2 py-0.5 ${ratio >= 7 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'}`}>
                AAA: {ratio >= 7 ? 'PASS' : 'FAIL'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Eyedropper & Dominant Palette Extractor
          </p>
          <input
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="w-full text-xs text-zinc-500 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:text-white dark:file:bg-zinc-100 dark:file:text-zinc-900"
          />
          <canvas
            ref={canvasRef}
            onClick={pickFromCanvas}
            className={`max-h-64 w-full cursor-crosshair rounded-lg border border-zinc-200 object-contain dark:border-zinc-800 ${
              imgSrc ? 'block' : 'hidden'
            }`}
          />

          {palette.length > 0 && (
            <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Extracted Palette</span>
                <button
                  type="button"
                  onClick={() => copy(cssVarsSnippet)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-[11px] dark:border-zinc-700"
                >
                  {copied === cssVarsSnippet ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  Copy CSS Vars
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {palette.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => {
                      setHex(col);
                      copy(col);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-zinc-200 p-1.5 text-left font-mono text-[11px] hover:border-zinc-900 dark:border-zinc-800"
                  >
                    <span className="h-5 w-5 shrink-0 rounded" style={{ backgroundColor: col }} />
                    <span className="truncate">{col}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
