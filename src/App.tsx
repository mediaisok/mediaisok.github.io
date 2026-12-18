import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Moon,
  Sun,
  ShieldCheck,
  Film,
  Clapperboard,
  Monitor,
  Video,
  Activity,
  Columns2,
  Maximize2,
  Crop,
  RotateCw,
  Scissors,
  Gauge,
  Rewind,
  Repeat,
  ZoomIn,
  SlidersHorizontal,
  EyeOff,
  Square,
  Eraser,
  Stamp,
  Grid3x3,
  Sparkles,
  Shuffle,
  Minimize2,
  Target,
  FileDown,
  FileCode,
  LayoutGrid,
  Table,
  Grid2x2,
  Type,
  MessageSquare,
  RefreshCw,
  Smartphone,
  PenTool,
  Globe,
  Cpu,
  Code2,
  Sliders,
  VolumeX,
  Images,
  Camera,
  PlaySquare,
  Music,
  AudioLines,
  Layers,
  Waves,
  AlignLeft,
  GitCompare,
  Binary,
  QrCode,
  Barcode,
  Info,
  SplitSquareHorizontal,
  Palette,
  LayoutTemplate,
  FolderEdit
} from 'lucide-react';
import { CATEGORIES, TOOLS, type ToolCategory, type ToolDefinition } from './types/tools';
import { MediaWorkspace } from './components/MediaWorkspace';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Film,
  Clapperboard,
  Monitor,
  Video,
  Activity,
  Columns2,
  Maximize2,
  Crop,
  RotateCw,
  Scissors,
  Gauge,
  Rewind,
  Repeat,
  ZoomIn,
  SlidersHorizontal,
  EyeOff,
  Square,
  Eraser,
  Stamp,
  Grid3x3,
  Sparkles,
  Shuffle,
  Minimize2,
  Target,
  FileDown,
  FileCode,
  LayoutGrid,
  Table,
  Grid2x2,
  Type,
  MessageSquare,
  RefreshCw,
  Smartphone,
  PenTool,
  Globe,
  Cpu,
  Code2,
  Sliders,
  VolumeX,
  Images,
  Camera,
  PlaySquare,
  Music,
  AudioLines,
  Layers,
  Waves,
  AlignLeft,
  GitCompare,
  Binary,
  QrCode,
  Barcode,
  Info,
  SplitSquareHorizontal,
  Palette,
  LayoutTemplate,
  FolderEdit
};

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolDefinition | null>(null);
  const [category, setCategory] = useState<ToolCategory>('all');
  const [query, setQuery] = useState('');
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('mediaisok_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('mediaisok_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        setActiveTool(null);
        setTimeout(() => searchRef.current?.focus(), 20);
      } else if (e.key === 'Escape' && activeTool) {
        setActiveTool(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 transition-colors dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-zinc-50/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setActiveTool(null);
              setQuery('');
            }}
            className="flex items-center gap-1.5 text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <span>mediaisok</span>
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
          </button>

          <div className="flex items-center gap-2">
            <a
              href="https://pdfsareok.arjunramphal.dev"
              target="_blank"
              rel="noreferrer"
              className="hidden rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-900 hover:text-zinc-900 sm:inline-flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-zinc-100"
            >
              PDF Tools
            </a>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:border-zinc-900 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-zinc-100"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {activeTool ? (
          <MediaWorkspace tool={activeTool} onBack={() => setActiveTool(null)} />
        ) : (
          <div className="space-y-8">
            <section className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                {TOOLS.length} media tools. 100% client-side. Files never leave your browser.
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-100">
                GIF, image, video & audio tools, minus the clutter.
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Make, resize, crop, optimize, split, filter, convert, trim, and analyze media locally with zero ads or uploads.
              </p>
            </section>

            <section className="space-y-4">
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search tools (press /)"
                  className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-4 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-400"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      category === cat.id
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredTools.map((tool) => {
                const Icon = ICON_MAP[tool.icon] || Film;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool)}
                    className="group flex flex-col items-start rounded-xl border border-zinc-200/90 bg-white p-4 text-left transition-all hover:border-zinc-900 hover:shadow-xs dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-400"
                  >
                    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:group-hover:border-indigo-900/60 dark:group-hover:bg-indigo-950/30 dark:group-hover:text-indigo-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{tool.name}</h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {tool.description}
                    </p>
                  </button>
                );
              })}
            </section>

            {filteredTools.length === 0 && (
              <div className="rounded-xl border border-dashed border-zinc-300 py-12 text-center text-sm text-zinc-500 dark:border-zinc-800">
                No tools matching "{query}".
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="mt-12 border-t border-zinc-200/70 py-6 dark:border-zinc-800/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-zinc-500 sm:px-6">
          <span>mediaisok.arjunramphal.dev</span>
          <span>All processing runs locally in your browser.</span>
        </div>
      </footer>
    </div>
  );
}
