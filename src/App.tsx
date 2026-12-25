import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Moon,
  Sun,
  ShieldCheck,
  Pin,
  Clock,
  X,
  Loader2,
  Film,
  ListVideo,
  Clapperboard,
  Monitor,
  MonitorSmartphone,
  Video,
  Activity,
  Columns2,
  Maximize2,
  Crop,
  Circle,
  Frame,
  RotateCw,
  Scissors,
  Gauge,
  Rewind,
  Repeat,
  Repeat2,
  ZoomIn,
  SlidersHorizontal,
  Sparkle,
  Highlighter,
  EyeOff,
  Square,
  Eraser,
  Stamp,
  Grid3x3,
  Sparkles,
  Shuffle,
  FileVideo,
  Minimize2,
  Target,
  FileDown,
  FileCode,
  LayoutGrid,
  LayoutDashboard,
  Table,
  Grid2x2,
  Smile,
  Type,
  MessageSquare,
  RefreshCw,
  FileAudio,
  Smartphone,
  PenTool,
  Printer,
  Globe,
  Cpu,
  Code2,
  Combine,
  Sliders,
  VolumeX,
  Music2,
  Captions,
  Images,
  Camera,
  PlaySquare,
  Mic,
  Music,
  AudioLines,
  SlidersVertical,
  RotateCcw,
  Tv,
  Layers,
  Waves,
  FileText,
  ScanText,
  AlignLeft,
  GitCompare,
  Binary,
  Aperture,
  QrCode,
  ScanLine,
  Barcode,
  Info,
  SplitSquareHorizontal,
  Palette,
  LayoutTemplate,
  FolderEdit
} from 'lucide-react';
import { CATEGORIES, TOOLS, type ToolCategory, type ToolDefinition, type ToolId } from './types/tools';
import { applySeoForTool } from './lib/seo';

const MediaWorkspace = lazy(() =>
  import('./components/MediaWorkspace').then((m) => ({ default: m.MediaWorkspace }))
);

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Film,
  ListVideo,
  Clapperboard,
  Monitor,
  MonitorSmartphone,
  Video,
  Activity,
  Columns2,
  Maximize2,
  Crop,
  Circle,
  Frame,
  RotateCw,
  Scissors,
  Gauge,
  Rewind,
  Repeat,
  Repeat2,
  ZoomIn,
  SlidersHorizontal,
  Sparkle,
  Highlighter,
  EyeOff,
  Square,
  Eraser,
  Stamp,
  Grid3x3,
  Sparkles,
  Shuffle,
  FileVideo,
  Minimize2,
  Target,
  FileDown,
  FileCode,
  LayoutGrid,
  LayoutDashboard,
  Table,
  Grid2x2,
  Smile,
  Type,
  MessageSquare,
  RefreshCw,
  FileAudio,
  Smartphone,
  PenTool,
  Printer,
  Globe,
  Cpu,
  Code2,
  Combine,
  Sliders,
  VolumeX,
  Music2,
  Captions,
  Images,
  Camera,
  PlaySquare,
  Mic,
  Music,
  AudioLines,
  SlidersVertical,
  RotateCcw,
  Tv,
  Layers,
  Waves,
  FileText,
  ScanText,
  AlignLeft,
  GitCompare,
  Binary,
  Aperture,
  QrCode,
  ScanLine,
  Barcode,
  Info,
  SplitSquareHorizontal,
  Palette,
  LayoutTemplate,
  FolderEdit
};

const PASTE_QUICK_TOOLS: { id: ToolId; label: string }[] = [
  { id: 'crop', label: 'Crop' },
  { id: 'circle-crop', label: 'Circle Crop' },
  { id: 'photo-annotator', label: 'Annotate' },
  { id: 'meme-generator', label: 'Meme' },
  { id: 'image-compress', label: 'Compress' },
  { id: 'screenshot-beautifier', label: 'Beautify' },
  { id: 'bg-remove', label: 'Remove BG' },
  { id: 'image-ocr', label: 'OCR Text' },
  { id: 'qr-scanner', label: 'Scan QR' }
];

function getToolFromLocation(): ToolDefinition | null {
  const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '').trim();
  if (pathSlug) {
    const byPath = TOOLS.find((t) => t.id === pathSlug);
    if (byPath) return byPath;
  }
  const hashSlug = window.location.hash.replace(/^#\/?/, '').trim();
  if (hashSlug) {
    const byHash = TOOLS.find((t) => t.id === hashSlug);
    if (byHash) {
      window.history.replaceState(null, '', `/${byHash.id}`);
      return byHash;
    }
  }
  return null;
}

function loadIdList(key: string): ToolId[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolDefinition | null>(() => getToolFromLocation());
  const [chainedFiles, setChainedFiles] = useState<File[] | undefined>(undefined);
  const [pastedFile, setPastedFile] = useState<{ file: File; url: string } | null>(null);
  const [pinnedIds, setPinnedIds] = useState<ToolId[]>(() => loadIdList('mediaisok_pinned'));
  const [recentIds, setRecentIds] = useState<ToolId[]>(() => loadIdList('mediaisok_recent'));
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
    applySeoForTool(activeTool);
  }, [activeTool]);

  const openTool = (tool: ToolDefinition | null, initialFiles?: File[]) => {
    setActiveTool(tool);
    setChainedFiles(initialFiles);
    if (tool) {
      const targetPath = `/${tool.id}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      setRecentIds((prev) => {
        const next = [tool.id, ...prev.filter((id) => id !== tool.id)].slice(0, 6);
        localStorage.setItem('mediaisok_recent', JSON.stringify(next));
        return next;
      });
    } else if (window.location.pathname !== '/' || window.location.hash) {
      window.history.pushState(null, '', '/');
    }
  };

  const handleChainTool = (toolId: ToolId, files: File[]) => {
    const target = TOOLS.find((t) => t.id === toolId);
    if (target) openTool(target, files);
  };

  const togglePin = (id: ToolId, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      localStorage.setItem('mediaisok_pinned', JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    const onNav = () => {
      setActiveTool(getToolFromLocation());
      setChainedFiles(undefined);
    };
    window.addEventListener('popstate', onNav);
    window.addEventListener('hashchange', onNav);
    return () => {
      window.removeEventListener('popstate', onNav);
      window.removeEventListener('hashchange', onNav);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        openTool(null);
        setTimeout(() => searchRef.current?.focus(), 20);
      } else if (e.key === 'Escape' && activeTool) {
        openTool(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool]);

  // Home-screen global clipboard paste (Ctrl+V) to jump straight into a tool
  useEffect(() => {
    if (activeTool) return;
    const onPaste = (e: ClipboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
      const f = item?.getAsFile();
      if (f) {
        e.preventDefault();
        setPastedFile((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return { file: f, url: URL.createObjectURL(f) };
        });
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeTool]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.keywords?.some((kw) => kw.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [category, query]);

  const pinnedTools = useMemo(
    () => pinnedIds.map((id) => TOOLS.find((t) => t.id === id)).filter((t): t is ToolDefinition => Boolean(t)),
    [pinnedIds]
  );

  const recentTools = useMemo(
    () =>
      recentIds
        .filter((id) => !pinnedIds.includes(id))
        .map((id) => TOOLS.find((t) => t.id === id))
        .filter((t): t is ToolDefinition => Boolean(t)),
    [recentIds, pinnedIds]
  );

  const relatedTools = useMemo(() => {
    if (!activeTool) return [];
    return TOOLS.filter((t) => t.category === activeTool.category && t.id !== activeTool.id).slice(0, 6);
  }, [activeTool]);

  const handleLinkClick = (e: React.MouseEvent, tool: ToolDefinition | null) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    openTool(tool);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 transition-colors dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-zinc-50/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              handleLinkClick(e, null);
              setQuery('');
            }}
            className="flex items-center gap-1.5 text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <span>mediaisok</span>
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
          </a>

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
          <div className="space-y-12">
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 py-24 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading workspace...
                </div>
              }
            >
              <MediaWorkspace
                tool={activeTool}
                initialFiles={chainedFiles}
                onBack={() => openTool(null)}
                onChainTool={handleChainTool}
              />
            </Suspense>

            {relatedTools.length > 0 && (
              <nav aria-label="Related tools" className="border-t border-zinc-200/80 pt-8 dark:border-zinc-800/80">
                <h2 className="mb-3 text-xs font-semibold tracking-wider text-zinc-500 uppercase">
                  Related {CATEGORIES.find((c) => c.id === activeTool.category)?.label} Tools
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {relatedTools.map((rel) => {
                    const RelIcon = ICON_MAP[rel.icon] || Film;
                    return (
                      <a
                        key={rel.id}
                        href={`/${rel.id}`}
                        onClick={(e) => handleLinkClick(e, rel)}
                        className="group flex items-start gap-3 rounded-xl border border-zinc-200/80 bg-white p-3.5 transition hover:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-500"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 group-hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                          <RelIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{rel.name}</p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {rel.description}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </nav>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            <section className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                {TOOLS.length} media tools. 100% client-side. Works offline.
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-100">
                GIF, image, video &amp; audio tools, minus the clutter.
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Compress, crop, convert, annotate, transcribe, and edit media locally with zero ads, watermarks, or uploads. Press <kbd className="rounded border border-zinc-300 px-1 py-0.5 font-mono text-[10px] dark:border-zinc-700">Ctrl+V</kbd> anywhere to paste an image.
              </p>
            </section>

            {/* Clipboard Paste-to-Start Banner */}
            {pastedFile && (
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                <div className="flex items-center gap-3">
                  <img
                    src={pastedFile.url}
                    alt="Pasted clipboard image"
                    className="h-12 w-12 rounded-lg border border-zinc-200 object-cover dark:border-zinc-800"
                  />
                  <div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Image pasted from clipboard. Open in:
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {PASTE_QUICK_TOOLS.map((qt) => (
                        <button
                          key={qt.id}
                          type="button"
                          onClick={() => {
                            const f = pastedFile.file;
                            setPastedFile(null);
                            handleChainTool(qt.id, [f]);
                          }}
                          className="rounded-md bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-indigo-500 dark:hover:text-white"
                        >
                          {qt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(pastedFile.url);
                    setPastedFile(null);
                  }}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-900 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </section>
            )}

            {/* Pinned & Recent Quick Strip */}
            {!query && category === 'all' && (pinnedTools.length > 0 || recentTools.length > 0) && (
              <section className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/80 bg-white/80 px-3.5 py-2.5 text-xs dark:border-zinc-800/80 dark:bg-zinc-900/40">
                {pinnedTools.length > 0 && (
                  <>
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-400">
                      <Pin className="h-3 w-3 text-indigo-500" /> Pinned:
                    </span>
                    {pinnedTools.map((t) => (
                      <a
                        key={t.id}
                        href={`/${t.id}`}
                        onClick={(e) => handleLinkClick(e, t)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:border-indigo-500 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300"
                      >
                        {t.name}
                      </a>
                    ))}
                  </>
                )}
                {recentTools.length > 0 && (
                  <>
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-400">
                      <Clock className="h-3 w-3" /> Recent:
                    </span>
                    {recentTools.map((t) => (
                      <a
                        key={t.id}
                        href={`/${t.id}`}
                        onClick={(e) => handleLinkClick(e, t)}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                      >
                        {t.name}
                      </a>
                    ))}
                  </>
                )}
              </section>
            )}

            <section className="space-y-4">
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search tools, e.g. discord, circle crop, wav to mp3 (/)"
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
                const isPinned = pinnedIds.includes(tool.id);
                return (
                  <a
                    key={tool.id}
                    href={`/${tool.id}`}
                    onClick={(e) => handleLinkClick(e, tool)}
                    className="group relative flex flex-col items-start rounded-xl border border-zinc-200/90 bg-white p-4 text-left transition-all hover:border-zinc-900 hover:shadow-xs dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-400"
                  >
                    <button
                      type="button"
                      onClick={(e) => togglePin(tool.id, e)}
                      aria-label={isPinned ? 'Unpin tool' : 'Pin tool'}
                      className={`absolute top-3 right-3 rounded-md p-1 transition ${
                        isPinned
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-zinc-700 dark:text-zinc-700 dark:hover:text-zinc-300'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:group-hover:border-indigo-900/60 dark:group-hover:bg-indigo-950/30 dark:group-hover:text-indigo-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h2 className="pr-5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">{tool.name}</h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {tool.description}
                    </p>
                  </a>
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
          <span>All {TOOLS.length} tools run 100% locally in your browser with zero uploads.</span>
        </div>
      </footer>
    </div>
  );
}
