import React, { useRef, useState } from 'react';

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface InteractiveCropBoxProps {
  src: string;
  margins: CropMargins;
  onChange: (next: CropMargins) => void;
  mediaType?: 'image' | 'video';
}

const ASPECT_PRESETS: { label: string; ratio: number | null }[] = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '16:9', ratio: 16 / 9 },
  { label: '9:16', ratio: 9 / 16 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '4:3', ratio: 4 / 3 }
];

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

export const InteractiveCropBox: React.FC<InteractiveCropBoxProps> = ({
  src,
  margins,
  onChange,
  mediaType = 'image'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const dragOrigin = useRef<{ x: number; y: number; start: CropMargins } | null>(null);

  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

  const applyAspect = (ratio: number | null) => {
    const iw = mediaType === 'video' ? videoRef.current?.videoWidth || 1 : imgRef.current?.naturalWidth || 1;
    const ih = mediaType === 'video' ? videoRef.current?.videoHeight || 1 : imgRef.current?.naturalHeight || 1;
    if (!ratio || iw <= 1 || ih <= 1) {
      onChange({ top: 0, right: 0, bottom: 0, left: 0 });
      return;
    }
    const imgRatio = iw / ih;

    if (imgRatio > ratio) {
      // Trim left/right
      const keepWPct = (ratio / imgRatio) * 100;
      const side = Math.round(((100 - keepWPct) / 2) * 10) / 10;
      onChange({ top: 0, bottom: 0, left: side, right: side });
    } else {
      // Trim top/bottom
      const keepHPct = (imgRatio / ratio) * 100;
      const vert = Math.round(((100 - keepHPct) / 2) * 10) / 10;
      onChange({ top: vert, bottom: vert, left: 0, right: 0 });
    }
  };

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragMode(mode);
    dragOrigin.current = { x: e.clientX, y: e.clientY, start: { ...margins } };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragMode || !dragOrigin.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragOrigin.current.x) / rect.width) * 100;
    const dyPct = ((e.clientY - dragOrigin.current.y) / rect.height) * 100;
    const s = dragOrigin.current.start;
    const minSpan = 5;

    if (dragMode === 'move') {
      const boxW = 100 - s.left - s.right;
      const boxH = 100 - s.top - s.bottom;
      const nextLeft = clamp(s.left + dxPct, 0, 100 - boxW);
      const nextTop = clamp(s.top + dyPct, 0, 100 - boxH);
      onChange({
        left: Math.round(nextLeft * 10) / 10,
        right: Math.round((100 - nextLeft - boxW) * 10) / 10,
        top: Math.round(nextTop * 10) / 10,
        bottom: Math.round((100 - nextTop - boxH) * 10) / 10
      });
    } else {
      let { top, right, bottom, left } = s;
      if (dragMode === 'nw' || dragMode === 'sw') {
        left = clamp(s.left + dxPct, 0, 100 - s.right - minSpan);
      }
      if (dragMode === 'ne' || dragMode === 'se') {
        right = clamp(s.right - dxPct, 0, 100 - s.left - minSpan);
      }
      if (dragMode === 'nw' || dragMode === 'ne') {
        top = clamp(s.top + dyPct, 0, 100 - s.bottom - minSpan);
      }
      if (dragMode === 'sw' || dragMode === 'se') {
        bottom = clamp(s.bottom - dyPct, 0, 100 - s.top - minSpan);
      }
      onChange({
        top: Math.round(top * 10) / 10,
        right: Math.round(right * 10) / 10,
        bottom: Math.round(bottom * 10) / 10,
        left: Math.round(left * 10) / 10
      });
    }
  };

  const endDrag = () => {
    setDragMode(null);
    dragOrigin.current = null;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium text-zinc-500">Presets:</span>
        {ASPECT_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyAspect(p.ratio)}
            className="rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-600 hover:border-zinc-900 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-400"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div
        ref={containerRef}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        className="relative inline-block max-w-full select-none overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
      >
        {mediaType === 'video' ? (
          <video
            ref={videoRef}
            src={src}
            muted
            playsInline
            loop
            autoPlay
            className="block max-h-80 w-auto max-w-full bg-black object-contain"
          />
        ) : (
          <img
            ref={imgRef}
            src={src}
            alt="Crop preview"
            draggable={false}
            className="block max-h-80 w-auto max-w-full object-contain"
          />
        )}

        {/* Dimmed outside masks */}
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-black/50" style={{ height: `${margins.top}%` }} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/50" style={{ height: `${margins.bottom}%` }} />
        <div
          className="pointer-events-none absolute left-0 bg-black/50"
          style={{ top: `${margins.top}%`, bottom: `${margins.bottom}%`, width: `${margins.left}%` }}
        />
        <div
          className="pointer-events-none absolute right-0 bg-black/50"
          style={{ top: `${margins.top}%`, bottom: `${margins.bottom}%`, width: `${margins.right}%` }}
        />

        {/* Draggable crop window */}
        <div
          onPointerDown={(e) => startDrag('move', e)}
          className="absolute cursor-move border-2 border-indigo-500 shadow-sm"
          style={{
            top: `${margins.top}%`,
            right: `${margins.right}%`,
            bottom: `${margins.bottom}%`,
            left: `${margins.left}%`
          }}
        >
          {/* Rule of thirds grid */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div key={idx} className="border border-white/25" />
            ))}
          </div>

          {/* Corner resize handles */}
          <div
            onPointerDown={(e) => startDrag('nw', e)}
            className="absolute -top-1.5 -left-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-indigo-600"
          />
          <div
            onPointerDown={(e) => startDrag('ne', e)}
            className="absolute -top-1.5 -right-1.5 h-3.5 w-3.5 cursor-nesw-resize rounded-sm border border-white bg-indigo-600"
          />
          <div
            onPointerDown={(e) => startDrag('sw', e)}
            className="absolute -bottom-1.5 -left-1.5 h-3.5 w-3.5 cursor-nesw-resize rounded-sm border border-white bg-indigo-600"
          />
          <div
            onPointerDown={(e) => startDrag('se', e)}
            className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-indigo-600"
          />
        </div>
      </div>
      <p className="text-[11px] text-zinc-500">Drag the box to move or pull any corner handle to resize.</p>
    </div>
  );
};
