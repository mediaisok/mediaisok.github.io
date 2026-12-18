import React, { useMemo, useState } from 'react';
import { Copy, Check } from 'lucide-react';

interface TextToolsPanelProps {
  mode: 'text-transform' | 'text-diff' | 'text-encode';
}

export const TextToolsPanel: React.FC<TextToolsPanelProps> = ({ mode }) => {
  const [input, setInput] = useState('Hello world!\nSecond line here\nHello world!\n\nFourth line');
  const [second, setSecond] = useState('Hello world!\nSecond line edited\nFourth line\nAdded fifth line');
  const [findRegex, setFindRegex] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [delimiter, setDelimiter] = useState(', ');
  const [csvCol, setCsvCol] = useState(1);
  const [encodeMode, setEncodeMode] = useState<'base64' | 'url' | 'html'>('base64');
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => {
    const chars = input.length;
    const words = input.trim() ? input.trim().split(/\s+/).length : 0;
    const lines = input ? input.split('\n').length : 0;
    const sentences = (input.match(/[.!?]+/g) || []).length || (words > 0 ? 1 : 0);
    const avgWordsPerSentence = words > 0 ? (words / sentences).toFixed(1) : '0';
    return { chars, words, lines, sentences, avgWordsPerSentence };
  }, [input]);

  const copyText = (txt: string) => {
    navigator.clipboard.writeText(txt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (mode === 'text-encode') {
    const encoded = (() => {
      try {
        if (encodeMode === 'base64') return btoa(unescape(encodeURIComponent(input)));
        if (encodeMode === 'url') return encodeURIComponent(input);
        return input
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      } catch {
        return 'Encoding error.';
      }
    })();

    const handleDecode = () => {
      try {
        if (encodeMode === 'base64') setInput(decodeURIComponent(escape(atob(input.trim()))));
        else if (encodeMode === 'url') setInput(decodeURIComponent(input));
        else {
          const el = document.createElement('textarea');
          el.innerHTML = input;
          setInput(el.value);
        }
      } catch {
        // ignore invalid decode
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['base64', 'url', 'html'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setEncodeMode(m)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium uppercase ${
                encodeMode === m
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              {m}
            </button>
          ))}
          <button
            type="button"
            onClick={handleDecode}
            className="ml-auto rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900"
          >
            Decode Input In-Place
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={10}
            placeholder="Input text..."
            className="w-full rounded-xl border border-zinc-200 bg-white p-4 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900"
          />
          <div className="relative">
            <textarea
              readOnly
              value={encoded}
              rows={10}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
            <button
              type="button"
              onClick={() => copyText(encoded)}
              className="absolute top-3 right-3 inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'text-diff') {
    const linesA = input.split('\n');
    const linesB = second.split('\n');
    const setA = new Set(linesA);
    const setB = new Set(linesB);

    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={8}
            placeholder="Original text"
            className="w-full rounded-xl border border-zinc-200 bg-white p-3.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900"
          />
          <textarea
            value={second}
            onChange={(e) => setSecond(e.target.value)}
            rows={8}
            placeholder="Revised text"
            className="w-full rounded-xl border border-zinc-200 bg-white p-3.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>

        <div className="flex flex-wrap gap-4 rounded-xl border border-zinc-200 bg-white px-4 py-3 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          <span>Words: {stats.words}</span>
          <span>Chars: {stats.chars}</span>
          <span>Lines: {stats.lines}</span>
          <span>Avg words/sentence: {stats.avgWordsPerSentence}</span>
        </div>

        <div className="space-y-1 rounded-xl border border-zinc-200 bg-white p-4 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">
          {linesA
            .filter((l) => !setB.has(l))
            .map((l, i) => (
              <div key={`r-${i}`} className="rounded bg-rose-50 px-2 py-1 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                - {l}
              </div>
            ))}
          {linesB
            .filter((l) => !setA.has(l))
            .map((l, i) => (
              <div key={`a-${i}`} className="rounded bg-emerald-50 px-2 py-1 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                + {l}
              </div>
            ))}
        </div>
      </div>
    );
  }

  // Default: text-transform
  const applyOp = (op: string) => {
    const lines = input.split('\n');
    switch (op) {
      case 'upper': setInput(input.toUpperCase()); break;
      case 'lower': setInput(input.toLowerCase()); break;
      case 'title': setInput(input.replace(/\b\w/g, (c) => c.toUpperCase())); break;
      case 'slug': setInput(input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); break;
      case 'sort': setInput([...lines].sort((a, b) => a.localeCompare(b)).join('\n')); break;
      case 'dedupe': setInput(Array.from(new Set(lines)).join('\n')); break;
      case 'empty': setInput(lines.filter((l) => l.trim().length > 0).join('\n')); break;
      case 'reverse': setInput([...lines].reverse().join('\n')); break;
      case 'numbers': setInput(lines.map((l, i) => `${i + 1}. ${l}`).join('\n')); break;
      case 'whitespace': setInput(input.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()); break;
      case 'join': setInput(lines.filter((l) => l.trim()).join(delimiter)); break;
      case 'csv':
        setInput(
          lines
            .map((l) => {
              const parts = l.split(/[,\t]/);
              return (parts[Math.max(0, csvCol - 1)] || '').trim();
            })
            .join('\n')
        );
        break;
      case 'regex':
        if (findRegex) {
          try {
            setInput(input.replace(new RegExp(findRegex, 'g'), replaceText));
          } catch {
            // invalid regex
          }
        }
        break;
      case 'lorem':
        setInput(
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.'
        );
        break;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
        <div className="flex gap-4">
          <span>{stats.chars} chars</span>
          <span>{stats.words} words</span>
          <span>{stats.lines} lines</span>
        </div>
        <button
          type="button"
          onClick={() => copyText(input)}
          className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-zinc-700 hover:border-zinc-900 dark:border-zinc-700 dark:text-zinc-300"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={10}
        className="w-full rounded-xl border border-zinc-200 bg-white p-4 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900"
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          ['upper', 'UPPERCASE'],
          ['lower', 'lowercase'],
          ['title', 'Title Case'],
          ['slug', 'URL Slug'],
          ['sort', 'Sort Lines'],
          ['dedupe', 'Remove Duplicates'],
          ['empty', 'Remove Empty Lines'],
          ['reverse', 'Reverse Lines'],
          ['numbers', 'Add Line Numbers'],
          ['whitespace', 'Clean Whitespace'],
          ['lorem', 'Lorem Ipsum']
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => applyOp(id)}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-400"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs sm:grid-cols-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={findRegex}
            onChange={(e) => setFindRegex(e.target.value)}
            placeholder="Find (regex)"
            className="w-full rounded border border-zinc-300 bg-transparent px-2 py-1 font-mono dark:border-zinc-700"
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace"
            className="w-full rounded border border-zinc-300 bg-transparent px-2 py-1 font-mono dark:border-zinc-700"
          />
          <button
            type="button"
            onClick={() => applyOp('regex')}
            className="shrink-0 rounded bg-zinc-900 px-2.5 py-1 text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Run
          </button>
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            value={delimiter}
            onChange={(e) => setDelimiter(e.target.value)}
            placeholder="Join delimiter"
            className="w-full rounded border border-zinc-300 bg-transparent px-2 py-1 font-mono dark:border-zinc-700"
          />
          <button
            type="button"
            onClick={() => applyOp('join')}
            className="shrink-0 rounded border border-zinc-300 px-2.5 py-1 dark:border-zinc-700"
          >
            Join
          </button>
        </div>

        <div className="flex gap-1.5">
          <input
            type="number"
            min={1}
            value={csvCol}
            onChange={(e) => setCsvCol(Number(e.target.value))}
            className="w-20 rounded border border-zinc-300 bg-transparent px-2 py-1 font-mono dark:border-zinc-700"
          />
          <button
            type="button"
            onClick={() => applyOp('csv')}
            className="flex-1 rounded border border-zinc-300 px-2.5 py-1 dark:border-zinc-700"
          >
            Extract CSV Column
          </button>
        </div>
      </div>
    </div>
  );
};
