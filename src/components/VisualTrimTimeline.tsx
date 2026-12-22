import React from 'react';

interface VisualTrimTimelineProps {
  duration: number;
  startSec: number;
  endSec: number;
  onChange: (start: number, end: number) => void;
}

export const VisualTrimTimeline: React.FC<VisualTrimTimelineProps> = ({
  duration,
  startSec,
  endSec,
  onChange
}) => {
  const maxDur = Math.max(0.5, duration);
  const clampedStart = Math.max(0, Math.min(startSec, maxDur - 0.1));
  const clampedEnd = Math.max(clampedStart + 0.1, Math.min(endSec, maxDur));
  const leftPct = (clampedStart / maxDur) * 100;
  const widthPct = ((clampedEnd - clampedStart) / maxDur) * 100;

  return (
    <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
        <span>Start: {clampedStart.toFixed(1)}s</span>
        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
          Selected: {(clampedEnd - clampedStart).toFixed(1)}s
        </span>
        <span>End: {clampedEnd.toFixed(1)}s / {maxDur.toFixed(1)}s</span>
      </div>

      <div className="relative h-7 select-none">
        {/* Track */}
        <div className="absolute top-1/2 right-0 left-0 h-2 -translate-y-1/2 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        {/* Active range */}
        <div
          className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-indigo-600"
          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
        />

        {/* Dual range sliders */}
        <input
          type="range"
          min={0}
          max={maxDur}
          step={0.1}
          value={clampedStart}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(Math.min(v, clampedEnd - 0.1), clampedEnd);
          }}
          className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-ew-resize [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-indigo-600"
        />
        <input
          type="range"
          min={0}
          max={maxDur}
          step={0.1}
          value={clampedEnd}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(clampedStart, Math.max(v, clampedStart + 0.1));
          }}
          className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-ew-resize [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-zinc-900 dark:[&::-webkit-slider-thumb]:bg-zinc-100"
        />
      </div>
    </div>
  );
};
