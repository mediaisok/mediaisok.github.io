import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, Upload } from 'lucide-react';
import { downloadBlob } from '../lib/mediaUtils';

export const OcrPanel: React.FC<{ initialFiles?: File[] }> = ({ initialFiles }) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [lang, setLang] = useState('eng');
  const [text, setText] = useState('');
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const selectFile = (f: File) => {
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setText('');
    setError('');
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) selectFile(initialFiles[0]);
  }, [initialFiles]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
      const f = item?.getAsFile();
      if (f) selectFile(f);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const runOcr = async () => {
    if (!file) return;
    setRunning(true);
    setProgress(5);
    setStatus('Loading local OCR engine...');
    setError('');
    try {
      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(file, lang, {
        logger: (m) => {
          if (m.status) setStatus(m.status);
          if (typeof m.progress === 'number') setProgress(Math.round(m.progress * 100));
        }
      });
      setText(result.data.text.trim());
      setProgress(100);
      setStatus('Done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OCR failed.');
    } finally {
      setRunning(false);
    }
  };

  const copyText = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
            <Upload className="h-3.5 w-3.5" /> {file ? 'Change Image' : 'Upload or Paste (Ctrl+V)'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) selectFile(f);
                e.target.value = '';
              }}
            />
          </label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-transparent px-2.5 py-2 text-xs dark:border-zinc-700"
          >
            <option value="eng">English</option>
            <option value="spa">Spanish</option>
            <option value="fra">French</option>
            <option value="deu">German</option>
            <option value="por">Portuguese</option>
            <option value="ita">Italian</option>
          </select>
          <button
            type="button"
            disabled={!file || running}
            onClick={runOcr}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {running && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {running ? `${progress}%` : 'Extract Text'}
          </button>
        </div>

        {running && (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="font-mono text-[11px] text-zinc-500">{status}</p>
          </div>
        )}

        {previewUrl && (
          <img src={previewUrl} alt="OCR input" className="max-h-72 w-full rounded-lg border border-zinc-200 object-contain dark:border-zinc-800" />
        )}

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-zinc-500">Extracted Text</p>
          {text && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={copyText}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs dark:border-zinc-700"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadBlob(new Blob([text], { type: 'text/plain' }), 'extracted_text.txt')}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs dark:border-zinc-700"
              >
                <Download className="h-3 w-3" /> .txt
              </button>
            </div>
          )}
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          placeholder="Extracted text will appear here..."
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-800 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        />
      </div>
    </div>
  );
};
