import React, { useRef, useState } from 'react';
import { Copy, Check } from 'lucide-react';

function hexToRgbValues(hex: string) {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16) || 0;
  const g = parseInt(c.slice(2, 4), 16) || 0;
  const b = parseInt(c.slice(4, 6), 16) || 0;
  return { r, g, b };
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

export const ColorPickerPanel: React.FC = () => {
  const [hex, setHex] = useState('#4f46e5');
  const [copied, setCopied] = useState('');
  const [imgSrc, setImgSrc] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { r, g, b } = hexToRgbValues(hex);
  const { h, s, l } = rgbToHsl(r, g, b);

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
    const nextHex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    setHex(nextHex);
  };

  return (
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
            <p className="text-xs text-zinc-500">Selected Color</p>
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
      </div>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Pick Color from Image (click any pixel)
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
          className={`max-h-72 w-full cursor-crosshair rounded-lg border border-zinc-200 object-contain dark:border-zinc-800 ${
            imgSrc ? 'block' : 'hidden'
          }`}
        />
      </div>
    </div>
  );
};
