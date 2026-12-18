import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  Trash2
} from 'lucide-react';
import type { MediaOutput, ToolDefinition } from '../types/tools';
import { DropZone } from './DropZone';
import { TextToolsPanel } from './TextToolsPanel';
import { ScreenRecorderPanel } from './ScreenRecorderPanel';
import { ColorPickerPanel } from './ColorPickerPanel';
import { downloadBlob, formatBytes, loadImageFromFile } from '../lib/mediaUtils';

import {
  analyzeGif,
  changeGifSpeed,
  combineGifs,
  cropMedia,
  cutGifDuration,
  cutSpriteSheet,
  gifToSpriteSheet,
  gifToVideo,
  loopOrExtendGif,
  makeGifFromImages,
  optimizeGif,
  resizeMedia,
  reverseOrBoomerangGif,
  rotateFlipMedia,
  shuffleGifFrames,
  splitGifToFrames,
  staticImageToAnimatedGif,
  videoToGif
} from '../lib/engines/gifEngine';
import {
  addTextOrWhiteCaption,
  applyCensor,
  applyEffects,
  applyImageOverlay,
  applyPixelOrHalftone,
  applyRoundOrReflection,
  compressStaticImage,
  compressToTargetKb,
  convertHeicFiles,
  convertImagesBatch,
  convertSvgTool,
  generateFaviconBundle,
  imageToArduinoBitmap,
  imageToDataUri,
  optimizeSvg,
  removeSolidBackground,
  type CensorRegion,
  type FilterSettings
} from '../lib/engines/effectsAndConvertEngine';
import {
  audioSpeedOrWaveform,
  captureVideoFrame,
  cutAndFadeAudio,
  extractAudioFromVideo,
  imagesToVideo,
  mergeAudioFiles,
  processVideoInBrowser,
  videoToImageSequence
} from '../lib/engines/videoAudioEngine';
import {
  bulkRenameToZip,
  compareTwoImages,
  createCollageOrPassport,
  generateBarcode,
  generateQrCode,
  inspectAndStripExif
} from '../lib/engines/utilitiesEngine';

interface MediaWorkspaceProps {
  tool: ToolDefinition;
  onBack: () => void;
}

export const MediaWorkspace: React.FC<MediaWorkspaceProps> = ({ tool, onBack }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [previewSrc, setPreviewSrc] = useState('');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [output, setOutput] = useState<MediaOutput | null>(null);
  const [copied, setCopied] = useState(false);

  // GIF Maker & Video-to-GIF
  const [gifDelay, setGifDelay] = useState(120);
  const [gifWidth, setGifWidth] = useState(480);
  const [gifLoops, setGifLoops] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [fps, setFps] = useState(12);
  const [combineDir, setCombineDir] = useState<'horizontal' | 'vertical'>('horizontal');

  // Transform
  const [resizeW, setResizeW] = useState(800);
  const [resizeH, setResizeH] = useState(600);
  const [upscaleFactor, setUpscaleFactor] = useState(2);
  const [pixelScaling, setPixelScaling] = useState(false);
  const [cropMargins, setCropMargins] = useState({ top: 5, right: 5, bottom: 5, left: 5 });
  const [rotAngle, setRotAngle] = useState<0 | 90 | 180 | 270>(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [cutStartFrame, setCutStartFrame] = useState(1);
  const [cutEndFrame, setCutEndFrame] = useState(20);
  const [speedMult, setSpeedMult] = useState(1.5);
  const [boomerang, setBoomerang] = useState(false);
  const [repeatCycles, setRepeatCycles] = useState(2);

  // Effects
  const [filters, setFilters] = useState<FilterSettings>({
    brightness: 100,
    contrast: 100,
    saturate: 100,
    grayscale: 0,
    sepia: 0,
    invert: 0,
    hueRotate: 0,
    blur: 0,
    vignette: false
  });
  const [censorRegions, setCensorRegions] = useState<CensorRegion[]>([]);
  const [censorStyle, setCensorStyle] = useState<'pixelate' | 'blur' | 'blackout'>('pixelate');
  const [censorStrength, setCensorStrength] = useState(12);
  const censorRef = useRef<HTMLDivElement>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number } | null>(null);

  const [roundMode, setRoundMode] = useState<'round' | 'reflection'>('round');
  const [roundRadius, setRoundRadius] = useState(28);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [bgTolerance, setBgTolerance] = useState(22);
  const [overlayFile, setOverlayFile] = useState<File | null>(null);
  const [overlayPos, setOverlayPos] = useState<'center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'>('bottom-right');
  const [overlayScale, setOverlayScale] = useState(24);
  const [overlayOpacity, setOverlayOpacity] = useState(0.85);
  const [pixelMode, setPixelMode] = useState<'pixel' | 'halftone'>('pixel');
  const [pixelCell, setPixelCell] = useState(8);
  const [staticMotion, setStaticMotion] = useState<'zoom' | 'pulse' | 'pan' | 'spin' | 'glitch'>('zoom');
  const [staticFrames, setStaticFrames] = useState(18);

  // Optimize & Split
  const [optColors, setOptColors] = useState(128);
  const [optDropNth, setOptDropNth] = useState(1);
  const [optScale, setOptScale] = useState(100);
  const [targetKb, setTargetKb] = useState(150);
  const [compressFmt, setCompressFmt] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/webp');
  const [compressQuality, setCompressQuality] = useState(0.78);
  const [splitFmt, setSplitFmt] = useState<'png' | 'jpeg'>('png');
  const [spriteCols, setSpriteCols] = useState(5);
  const [spriteRows, setSpriteRows] = useState(2);
  const [spriteSpacing, setSpriteSpacing] = useState(0);
  const [spriteOutMode, setSpriteOutMode] = useState<'zip' | 'gif'>('gif');

  // Text & Caption
  const [captionText, setCaptionText] = useState('mediaisok.');
  const [captionSize, setCaptionSize] = useState(32);
  const [captionColor, setCaptionColor] = useState('#ffffff');
  const [captionPos, setCaptionPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [captionStroke, setCaptionStroke] = useState(true);

  // Converters
  const [convFmt, setConvFmt] = useState<'jpg' | 'png' | 'webp' | 'gif' | 'bmp'>('webp');
  const [heicFmt, setHeicFmt] = useState<'image/jpeg' | 'image/png' | 'image/gif'>('image/jpeg');
  const [svgTarget, setSvgTarget] = useState<'png' | 'jpg' | 'webp' | 'svg'>('png');
  const [svgScale, setSvgScale] = useState(2);
  const [oledW, setOledW] = useState(128);
  const [oledH, setOledH] = useState(64);
  const [oledThresh, setOledThresh] = useState(128);
  const [oledInvert, setOledInvert] = useState(false);

  // Video & Audio
  const [vidMute, setVidMute] = useState(false);
  const [vidSpeed, setVidSpeed] = useState(1);
  const [vidFilterPreset, setVidFilterPreset] = useState('none');
  const [slideSec, setSlideSec] = useState(1.5);
  const [audioVol, setAudioVol] = useState(100);
  const [fadeIn, setFadeIn] = useState(0.5);
  const [fadeOut, setFadeOut] = useState(0.5);
  const [audioMode, setAudioMode] = useState<'speed' | 'waveform'>('waveform');
  const [waveColor, setWaveColor] = useState('#4f46e5');

  // Utilities
  const [qrText, setQrText] = useState('https://mediaisok.arjunramphal.dev');
  const [qrSize, setQrSize] = useState(320);
  const [qrDark, setQrDark] = useState('#18181b');
  const [qrLight, setQrLight] = useState('#ffffff');
  const [qrFmt, setQrFmt] = useState<'png' | 'svg'>('png');
  const [barcodeVal, setBarcodeVal] = useState('MEDIAISOK-2026');
  const [barcodeFmt, setBarcodeFmt] = useState('CODE128');
  const [collageMode, setCollageMode] = useState<'collage' | 'passport'>('collage');
  const [collageCols, setCollageCols] = useState(2);
  const [collageGap, setCollageGap] = useState(16);
  const [renamePrefix, setRenamePrefix] = useState('');
  const [renameSuffix, setRenameSuffix] = useState('');
  const [renameFind, setRenameFind] = useState('');
  const [renameReplace, setRenameReplace] = useState('');
  const [renameNum, setRenameNum] = useState(true);

  useEffect(() => {
    setOutput(null);
    setError('');
    setCensorRegions([]);
    if (!files[0]) {
      setPreviewSrc('');
      return;
    }
    const url = URL.createObjectURL(files[0]);
    setPreviewSrc(url);

    if (files[0].type.startsWith('image/') && !/\.heic$/i.test(files[0].name)) {
      loadImageFromFile(files[0])
        .then((img) => {
          setResizeW(img.naturalWidth);
          setResizeH(img.naturalHeight);
        })
        .catch(() => {});
    }
    return () => URL.revokeObjectURL(url);
  }, [files, tool.id]);

  // Special self-contained tool panels
  const renderStandalone = () => {
    if (tool.id === 'text-transform' || tool.id === 'text-diff' || tool.id === 'text-encode') {
      return <TextToolsPanel mode={tool.id} />;
    }
    if (tool.id === 'screen-recorder') return <ScreenRecorderPanel />;
    if (tool.id === 'color-picker') return <ColorPickerPanel />;
    return null;
  };

  const standalone = renderStandalone();

  const handleRun = async () => {
    setProcessing(true);
    setProgress(5);
    setError('');
    setOutput(null);

    try {
      const f = files[0];
      let res: MediaOutput | null = null;

      switch (tool.id) {
        case 'gif-maker': res = await makeGifFromImages(files, gifDelay, gifWidth, gifLoops, setProgress); break;
        case 'video-to-gif': res = await videoToGif(f, startSec, endSec, fps, gifWidth, setProgress); break;
        case 'gif-to-video': res = await gifToVideo(f, setProgress); break;
        case 'gif-analyzer': res = await analyzeGif(f); setProgress(100); break;
        case 'combine-gifs': res = await combineGifs(files, combineDir, setProgress); break;
        case 'resize': res = await resizeMedia(f, resizeW, resizeH, pixelScaling, setProgress); break;
        case 'upscale': res = await resizeMedia(f, resizeW * upscaleFactor, resizeH * upscaleFactor, pixelScaling, setProgress); break;
        case 'crop': res = await cropMedia(f, cropMargins, setProgress); break;
        case 'rotate': res = await rotateFlipMedia(f, rotAngle, flipH, flipV, setProgress); break;
        case 'cut-gif': res = await cutGifDuration(f, cutStartFrame, cutEndFrame, setProgress); break;
        case 'speed': res = await changeGifSpeed(f, speedMult, setProgress); break;
        case 'reverse': res = await reverseOrBoomerangGif(f, boomerang, setProgress); break;
        case 'loop-extend': res = await loopOrExtendGif(f, gifLoops, repeatCycles, setProgress); break;
        case 'effects': res = await applyEffects(f, filters, setProgress); break;
        case 'censor': res = await applyCensor(f, censorRegions, censorStyle, censorStrength, setProgress); break;
        case 'round-reflection': res = await applyRoundOrReflection(f, roundMode, roundRadius, setProgress); break;
        case 'bg-remove': res = await removeSolidBackground(f, bgColor, bgTolerance, setProgress); break;
        case 'overlay':
          if (!overlayFile) throw new Error('Upload a watermark/overlay image in Settings first.');
          res = await applyImageOverlay(f, overlayFile, overlayPos, overlayScale, overlayOpacity, setProgress);
          break;
        case 'pixel-halftone': res = await applyPixelOrHalftone(f, pixelMode, pixelCell, setProgress); break;
        case 'static-to-gif': res = await staticImageToAnimatedGif(f, staticMotion, staticFrames, setProgress); break;
        case 'shuffle-frames': res = await shuffleGifFrames(f, setProgress); break;
        case 'gif-optimize': res = await optimizeGif(f, optColors, optDropNth, optScale, setProgress); break;
        case 'target-size': res = await compressToTargetKb(f, targetKb, setProgress); break;
        case 'image-compress': res = await compressStaticImage(f, compressFmt, compressQuality); setProgress(100); break;
        case 'svg-optimize': res = await optimizeSvg(f); setProgress(100); break;
        case 'split-frames': res = await splitGifToFrames(f, splitFmt, setProgress); break;
        case 'gif-to-sprite': res = await gifToSpriteSheet(f, spriteCols, spriteSpacing, setProgress); break;
        case 'sprite-cutter': res = await cutSpriteSheet(f, spriteCols, spriteRows, spriteOutMode, gifDelay, setProgress); break;
        case 'add-text': res = await addTextOrWhiteCaption(f, 'overlay', captionText, captionSize, captionColor, captionPos, captionStroke, setProgress); break;
        case 'white-caption': res = await addTextOrWhiteCaption(f, 'white-caption', captionText, captionSize, '#111827', 'top', false, setProgress); break;
        case 'image-converter': res = await convertImagesBatch(files, convFmt, compressQuality, setProgress); break;
        case 'heic-converter': res = await convertHeicFiles(files, heicFmt, setProgress); break;
        case 'svg-converter': res = await convertSvgTool(f, svgTarget, svgScale); setProgress(100); break;
        case 'favicon-ico': res = await generateFaviconBundle(f); setProgress(100); break;
        case 'gif-to-bitmap': res = await imageToArduinoBitmap(f, oledW, oledH, oledThresh, oledInvert); setProgress(100); break;
        case 'image-to-datauri': res = await imageToDataUri(f); setProgress(100); break;
        case 'video-cut': res = await processVideoInBrowser(f, { startSec, endSec }, setProgress); break;
        case 'video-transform':
          res = await processVideoInBrowser(
            f,
            {
              targetWidth: gifWidth,
              rotate: rotAngle,
              flipH,
              filter: vidFilterPreset === 'none' ? undefined : vidFilterPreset
            },
            setProgress
          );
          break;
        case 'video-speed-mute': res = await processVideoInBrowser(f, { speed: vidSpeed, mute: vidMute }, setProgress); break;
        case 'video-to-frames': res = await videoToImageSequence(f, fps, splitFmt, 60, setProgress); break;
        case 'video-screenshot': res = await captureVideoFrame(f, startSec, splitFmt); setProgress(100); break;
        case 'images-to-video': res = await imagesToVideo(files, slideSec, setProgress); break;
        case 'video-to-audio': res = await extractAudioFromVideo(f); setProgress(100); break;
        case 'audio-cut-fade': res = await cutAndFadeAudio(f, startSec, endSec, audioVol, fadeIn, fadeOut); setProgress(100); break;
        case 'audio-merge': res = await mergeAudioFiles(files); setProgress(100); break;
        case 'audio-speed-waveform': res = await audioSpeedOrWaveform(f, audioMode, speedMult, waveColor); setProgress(100); break;
        case 'qr-generator': res = await generateQrCode(qrText, qrSize, qrDark, qrLight, qrFmt); setProgress(100); break;
        case 'barcode-generator': res = await generateBarcode(barcodeVal, barcodeFmt, true); setProgress(100); break;
        case 'exif-tools': res = await inspectAndStripExif(f); setProgress(100); break;
        case 'compare-images':
          if (files.length < 2) throw new Error('Upload 2 images to compare.');
          res = await compareTwoImages(files[0], files[1]);
          setProgress(100);
          break;
        case 'collage-passport': res = await createCollageOrPassport(files, collageMode, collageCols, collageGap); setProgress(100); break;
        case 'bulk-rename': res = await bulkRenameToZip(files, renamePrefix, renameSuffix, renameFind, renameReplace, renameNum); setProgress(100); break;
      }

      if (res) setOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const canRun = tool.noFileRequired
    ? true
    : tool.id === 'combine-gifs' || tool.id === 'compare-images' || tool.id === 'audio-merge'
      ? files.length >= 2
      : files.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All tools
          </button>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">{tool.name}</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{tool.description}</p>
          </div>
        </div>
        <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 font-mono text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          local-only
        </span>
      </div>

      {standalone ? (
        standalone
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Dropzone + Live Interactive Preview + Output Preview */}
          <div className="space-y-5 lg:col-span-8">
            {!tool.noFileRequired && (
              <DropZone
                accept={tool.accept}
                multiple={tool.multiple}
                files={files}
                onFilesChange={setFiles}
              />
            )}

            {/* Live Crop / Censor / Media Preview */}
            {previewSrc && !output && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <div className="mb-2 flex items-center justify-between text-xs text-zinc-500">
                  <span>
                    {tool.id === 'censor' ? 'Click and drag on image to mark censor regions' : 'Input Preview'}
                  </span>
                  {tool.id === 'censor' && censorRegions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCensorRegions([])}
                      className="inline-flex items-center gap-1 text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" /> Clear ({censorRegions.length})
                    </button>
                  )}
                </div>

                {files[0]?.type.startsWith('video/') ? (
                  <video
                    src={previewSrc}
                    controls
                    onTimeUpdate={(e) => {
                      if (tool.id === 'video-screenshot') setStartSec(Number(e.currentTarget.currentTime.toFixed(2)));
                    }}
                    className="mx-auto max-h-[420px] rounded-lg bg-black"
                  />
                ) : files[0]?.type.startsWith('audio/') ? (
                  <audio src={previewSrc} controls className="w-full" />
                ) : (
                  <div className="flex justify-center">
                    <div
                      ref={censorRef}
                      onMouseDown={(e) => {
                        if (tool.id !== 'censor') return;
                        const rect = censorRef.current!.getBoundingClientRect();
                        const pt = {
                          x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
                          y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
                        };
                        setDragStart(pt);
                        setDragEnd(pt);
                      }}
                      onMouseMove={(e) => {
                        if (!dragStart) return;
                        const rect = censorRef.current!.getBoundingClientRect();
                        setDragEnd({
                          x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
                          y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
                        });
                      }}
                      onMouseUp={() => {
                        if (dragStart && dragEnd) {
                          const x = Math.min(dragStart.x, dragEnd.x);
                          const y = Math.min(dragStart.y, dragEnd.y);
                          const w = Math.abs(dragEnd.x - dragStart.x);
                          const h = Math.abs(dragEnd.y - dragStart.y);
                          if (w > 0.01 && h > 0.01) {
                            setCensorRegions((prev) => [...prev, { x, y, w, h }]);
                          }
                        }
                        setDragStart(null);
                        setDragEnd(null);
                      }}
                      className={`relative inline-block select-none ${tool.id === 'censor' ? 'cursor-crosshair' : ''}`}
                    >
                      <img
                        src={previewSrc}
                        alt="Preview"
                        draggable={false}
                        className="max-h-[460px] w-auto rounded"
                        style={
                          tool.id === 'effects'
                            ? {
                                filter: `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturate}%) grayscale(${filters.grayscale}%) sepia(${filters.sepia}%) invert(${filters.invert}%) hue-rotate(${filters.hueRotate}deg) blur(${filters.blur}px)`
                              }
                            : undefined
                        }
                      />

                      {tool.id === 'crop' && (
                        <div
                          className="pointer-events-none absolute border-2 border-dashed border-indigo-500 bg-indigo-500/10"
                          style={{
                            top: `${cropMargins.top}%`,
                            right: `${cropMargins.right}%`,
                            bottom: `${cropMargins.bottom}%`,
                            left: `${cropMargins.left}%`
                          }}
                        />
                      )}

                      {tool.id === 'censor' &&
                        censorRegions.map((r, i) => (
                          <div
                            key={i}
                            className="pointer-events-none absolute border border-indigo-500 bg-black/55"
                            style={{
                              left: `${r.x * 100}%`,
                              top: `${r.y * 100}%`,
                              width: `${r.w * 100}%`,
                              height: `${r.h * 100}%`
                            }}
                          />
                        ))}

                      {dragStart && dragEnd && (
                        <div
                          className="pointer-events-none absolute border border-dashed border-indigo-500 bg-indigo-500/20"
                          style={{
                            left: `${Math.min(dragStart.x, dragEnd.x) * 100}%`,
                            top: `${Math.min(dragStart.y, dragEnd.y) * 100}%`,
                            width: `${Math.abs(dragEnd.x - dragStart.x) * 100}%`,
                            height: `${Math.abs(dragEnd.y - dragStart.y) * 100}%`
                          }}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Output Preview */}
            {output?.previewUrl && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <p className="mb-2 text-xs font-medium text-zinc-500 uppercase">Result Preview</p>
                {output.previewType === 'video' ? (
                  <video src={output.previewUrl} controls className="mx-auto max-h-[460px] rounded-lg bg-black" />
                ) : output.previewType === 'audio' ? (
                  <audio src={output.previewUrl} controls className="w-full" />
                ) : (
                  <img src={output.previewUrl} alt="Result" className="mx-auto max-h-[460px] rounded-lg border border-zinc-200 dark:border-zinc-800" />
                )}
              </div>
            )}

            {/* Frame Gallery */}
            {output?.gallery && output.gallery.length > 0 && (
              <div className="grid grid-cols-3 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-4 md:grid-cols-6 dark:border-zinc-800 dark:bg-zinc-900/60">
                {output.gallery.map((item, i) => (
                  <div key={i} className="space-y-1 text-center">
                    <img src={item.url} alt={item.label} className="mx-auto h-20 w-full rounded border border-zinc-200 object-contain dark:border-zinc-800" />
                    <p className="font-mono text-[10px] text-zinc-500">{item.label}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Text Output */}
            {output?.previewText && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500 uppercase">Output</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(output.previewText || '');
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-xs dark:border-zinc-700"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 font-mono text-xs dark:bg-zinc-950">
                  {output.previewText}
                </pre>
              </div>
            )}
          </div>

          {/* Right: Options Sidebar */}
          <div className="space-y-4 lg:col-span-4">
            <div className="sticky top-20 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
              <h2 className="mb-4 text-xs font-semibold tracking-wider text-zinc-500 uppercase">Settings</h2>

              <div className="space-y-3 text-xs">
                {tool.id === 'gif-maker' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Frame Delay ({gifDelay} ms)</label>
                      <input type="range" min={30} max={1000} step={10} value={gifDelay} onChange={(e) => setGifDelay(Number(e.target.value))} className="w-full" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Output Width (px)</label>
                      <input type="number" value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Loop Count (0 = infinite)</label>
                      <input type="number" min={0} value={gifLoops} onChange={(e) => setGifLoops(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                    </div>
                  </>
                )}

                {(tool.id === 'video-to-gif' || tool.id === 'video-cut' || tool.id === 'audio-cut-fade') && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-zinc-500">Start (sec)</label>
                      <input type="number" step="0.1" min={0} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">End (sec)</label>
                      <input type="number" step="0.1" min={0} value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                    </div>
                  </div>
                )}

                {(tool.id === 'video-to-gif' || tool.id === 'video-to-frames') && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Frame Rate ({fps} FPS)</label>
                    <input type="range" min={1} max={24} value={fps} onChange={(e) => setFps(Number(e.target.value))} className="w-full" />
                  </div>
                )}

                {(tool.id === 'video-to-gif' || tool.id === 'video-transform') && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Width (px)</label>
                    <input type="number" value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                  </div>
                )}

                {tool.id === 'combine-gifs' && (
                  <select value={combineDir} onChange={(e) => setCombineDir(e.target.value as 'horizontal' | 'vertical')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="horizontal">Side by Side (Horizontal)</option>
                    <option value="vertical">Stacked (Vertical)</option>
                  </select>
                )}

                {tool.id === 'resize' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Width (px)</label>
                        <input type="number" value={resizeW} onChange={(e) => setResizeW(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Height (px)</label>
                        <input type="number" value={resizeH} onChange={(e) => setResizeH(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={pixelScaling} onChange={(e) => setPixelScaling(e.target.checked)} />
                      Nearest-neighbor (crisp pixel art)
                    </label>
                  </>
                )}

                {tool.id === 'upscale' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Scale Factor ({upscaleFactor}x)</label>
                      <select value={upscaleFactor} onChange={(e) => setUpscaleFactor(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value={2}>2x Enlarge</option>
                        <option value={3}>3x Enlarge</option>
                        <option value={4}>4x Enlarge</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={pixelScaling} onChange={(e) => setPixelScaling(e.target.checked)} />
                      Crisp pixel-art mode
                    </label>
                  </>
                )}

                {tool.id === 'crop' && (
                  <>
                    {(['top', 'right', 'bottom', 'left'] as const).map((s) => (
                      <div key={s}>
                        <label className="mb-1 flex justify-between capitalize text-zinc-500">
                          <span>{s}</span>
                          <span className="font-mono">{cropMargins[s]}%</span>
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={45}
                          value={cropMargins[s]}
                          onChange={(e) => setCropMargins((p) => ({ ...p, [s]: Number(e.target.value) }))}
                          className="w-full"
                        />
                      </div>
                    ))}
                  </>
                )}

                {(tool.id === 'rotate' || tool.id === 'video-transform') && (
                  <>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([0, 90, 180, 270] as const).map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => setRotAngle(a)}
                          className={`rounded-lg border py-1.5 font-mono ${rotAngle === a ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900' : 'border-zinc-200 dark:border-zinc-700'}`}
                        >
                          {a}°
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} />
                      Flip Horizontally
                    </label>
                    {tool.id === 'rotate' && (
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} />
                        Flip Vertically
                      </label>
                    )}
                  </>
                )}

                {tool.id === 'video-transform' && (
                  <select value={vidFilterPreset} onChange={(e) => setVidFilterPreset(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="none">No Filter</option>
                    <option value="grayscale(100%)">Grayscale</option>
                    <option value="sepia(80%)">Sepia</option>
                    <option value="contrast(135%) saturate(125%)">Vivid</option>
                    <option value="invert(100%)">Invert</option>
                  </select>
                )}

                {tool.id === 'cut-gif' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-zinc-500">Start Frame</label>
                      <input type="number" min={1} value={cutStartFrame} onChange={(e) => setCutStartFrame(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">End Frame</label>
                      <input type="number" min={1} value={cutEndFrame} onChange={(e) => setCutEndFrame(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                    </div>
                  </div>
                )}

                {(tool.id === 'speed' || (tool.id === 'audio-speed-waveform' && audioMode === 'speed')) && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Speed Multiplier ({speedMult}x)</label>
                    <input type="range" min={0.25} max={3} step={0.25} value={speedMult} onChange={(e) => setSpeedMult(Number(e.target.value))} className="w-full" />
                  </div>
                )}

                {tool.id === 'reverse' && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={boomerang} onChange={(e) => setBoomerang(e.target.checked)} />
                    Boomerang (forward + reverse loop)
                  </label>
                )}

                {tool.id === 'loop-extend' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Loop Count (0 = infinite)</label>
                      <input type="number" min={0} value={gifLoops} onChange={(e) => setGifLoops(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Repeat Cycles ({repeatCycles}x duration)</label>
                      <input type="range" min={1} max={6} value={repeatCycles} onChange={(e) => setRepeatCycles(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'effects' && (
                  <>
                    {(
                      [
                        ['brightness', 50, 180],
                        ['contrast', 50, 180],
                        ['saturate', 0, 200],
                        ['grayscale', 0, 100],
                        ['sepia', 0, 100],
                        ['invert', 0, 100],
                        ['hueRotate', 0, 360],
                        ['blur', 0, 12]
                      ] as const
                    ).map(([k, min, max]) => (
                      <div key={k}>
                        <label className="mb-0.5 flex justify-between capitalize text-zinc-500">
                          <span>{k}</span>
                          <span className="font-mono">{filters[k]}</span>
                        </label>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={filters[k]}
                          onChange={(e) => setFilters((p) => ({ ...p, [k]: Number(e.target.value) }))}
                          className="w-full"
                        />
                      </div>
                    ))}
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={filters.vignette} onChange={(e) => setFilters((p) => ({ ...p, vignette: e.target.checked }))} />
                      Add subtle vignette
                    </label>
                  </>
                )}

                {tool.id === 'censor' && (
                  <>
                    <select value={censorStyle} onChange={(e) => setCensorStyle(e.target.value as 'pixelate' | 'blur' | 'blackout')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="pixelate">Pixelate</option>
                      <option value="blur">Gaussian Blur</option>
                      <option value="blackout">Solid Blackout</option>
                    </select>
                    {censorStyle !== 'blackout' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Strength ({censorStrength})</label>
                        <input type="range" min={4} max={32} value={censorStrength} onChange={(e) => setCensorStrength(Number(e.target.value))} className="w-full" />
                      </div>
                    )}
                  </>
                )}

                {tool.id === 'round-reflection' && (
                  <>
                    <select value={roundMode} onChange={(e) => setRoundMode(e.target.value as 'round' | 'reflection')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="round">Round Corners</option>
                      <option value="reflection">Bottom Reflection</option>
                    </select>
                    {roundMode === 'round' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Corner Radius ({roundRadius}px)</label>
                        <input type="range" min={4} max={180} value={roundRadius} onChange={(e) => setRoundRadius(Number(e.target.value))} className="w-full" />
                      </div>
                    )}
                  </>
                )}

                {tool.id === 'bg-remove' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Background Color to Remove</label>
                      <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-9 w-full cursor-pointer rounded border border-zinc-300" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Tolerance ({bgTolerance}%)</label>
                      <input type="range" min={1} max={60} value={bgTolerance} onChange={(e) => setBgTolerance(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'overlay' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Watermark / Logo Image</label>
                      <input type="file" accept="image/*" onChange={(e) => setOverlayFile(e.target.files?.[0] || null)} className="w-full" />
                    </div>
                    <select value={overlayPos} onChange={(e) => setOverlayPos(e.target.value as typeof overlayPos)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="top-left">Top Left</option>
                      <option value="center">Center</option>
                    </select>
                    <div>
                      <label className="mb-1 block text-zinc-500">Scale ({overlayScale}%)</label>
                      <input type="range" min={8} max={80} value={overlayScale} onChange={(e) => setOverlayScale(Number(e.target.value))} className="w-full" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Opacity ({Math.round(overlayOpacity * 100)}%)</label>
                      <input type="range" min={0.1} max={1} step={0.05} value={overlayOpacity} onChange={(e) => setOverlayOpacity(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'pixel-halftone' && (
                  <>
                    <select value={pixelMode} onChange={(e) => setPixelMode(e.target.value as 'pixel' | 'halftone')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="pixel">Pixel Art</option>
                      <option value="halftone">Halftone Dot Screen</option>
                    </select>
                    <div>
                      <label className="mb-1 block text-zinc-500">Block / Dot Size ({pixelCell}px)</label>
                      <input type="range" min={4} max={24} value={pixelCell} onChange={(e) => setPixelCell(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'static-to-gif' && (
                  <>
                    <select value={staticMotion} onChange={(e) => setStaticMotion(e.target.value as typeof staticMotion)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="zoom">Smooth Zoom (Ken Burns)</option>
                      <option value="pulse">Pulse</option>
                      <option value="pan">Horizontal Pan</option>
                      <option value="spin">360° Spin</option>
                      <option value="glitch">Glitch Slice</option>
                    </select>
                    <div>
                      <label className="mb-1 block text-zinc-500">Frames ({staticFrames})</label>
                      <input type="range" min={8} max={36} value={staticFrames} onChange={(e) => setStaticFrames(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'gif-optimize' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Color Palette ({optColors} colors)</label>
                      <select value={optColors} onChange={(e) => setOptColors(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value={256}>256 colors (High)</option>
                        <option value={128}>128 colors (Balanced)</option>
                        <option value={64}>64 colors (Compact)</option>
                        <option value={32}>32 colors (Smallest)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Frame Dropping</label>
                      <select value={optDropNth} onChange={(e) => setOptDropNth(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value={1}>Keep all frames</option>
                        <option value={3}>Drop every 3rd frame</option>
                        <option value={2}>Drop every 2nd frame</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Scale ({optScale}%)</label>
                      <input type="range" min={25} max={100} step={5} value={optScale} onChange={(e) => setOptScale(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'target-size' && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Target Max Size (KB)</label>
                    <input type="number" min={10} value={targetKb} onChange={(e) => setTargetKb(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700" />
                  </div>
                )}

                {tool.id === 'image-compress' && (
                  <>
                    <select value={compressFmt} onChange={(e) => setCompressFmt(e.target.value as typeof compressFmt)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="image/webp">WebP (Best Compression)</option>
                      <option value="image/jpeg">JPEG</option>
                      <option value="image/png">PNG</option>
                    </select>
                    <div>
                      <label className="mb-1 block text-zinc-500">Quality ({Math.round(compressQuality * 100)}%)</label>
                      <input type="range" min={0.1} max={1} step={0.05} value={compressQuality} onChange={(e) => setCompressQuality(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {(tool.id === 'split-frames' || tool.id === 'video-to-frames' || tool.id === 'video-screenshot') && (
                  <select value={splitFmt} onChange={(e) => setSplitFmt(e.target.value as 'png' | 'jpeg')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="png">PNG (Lossless)</option>
                    <option value="jpeg">JPG (Smaller)</option>
                  </select>
                )}

                {tool.id === 'video-screenshot' && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Capture Timestamp (sec)</label>
                    <input type="number" step="0.1" min={0} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                  </div>
                )}

                {(tool.id === 'gif-to-sprite' || tool.id === 'sprite-cutter') && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Columns</label>
                        <input type="number" min={1} value={spriteCols} onChange={(e) => setSpriteCols(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      {tool.id === 'sprite-cutter' ? (
                        <div>
                          <label className="mb-1 block text-zinc-500">Rows</label>
                          <input type="number" min={1} value={spriteRows} onChange={(e) => setSpriteRows(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                        </div>
                      ) : (
                        <div>
                          <label className="mb-1 block text-zinc-500">Spacing (px)</label>
                          <input type="number" min={0} value={spriteSpacing} onChange={(e) => setSpriteSpacing(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                        </div>
                      )}
                    </div>
                    {tool.id === 'sprite-cutter' && (
                      <select value={spriteOutMode} onChange={(e) => setSpriteOutMode(e.target.value as 'zip' | 'gif')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value="gif">Export as Animated GIF</option>
                        <option value="zip">Export as PNG Tiles (ZIP)</option>
                      </select>
                    )}
                  </>
                )}

                {(tool.id === 'add-text' || tool.id === 'white-caption') && (
                  <>
                    <input type="text" value={captionText} onChange={(e) => setCaptionText(e.target.value)} placeholder="Caption text" className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700" />
                    <div>
                      <label className="mb-1 block text-zinc-500">Font Size ({captionSize}px)</label>
                      <input type="range" min={14} max={72} value={captionSize} onChange={(e) => setCaptionSize(Number(e.target.value))} className="w-full" />
                    </div>
                    {tool.id === 'add-text' && (
                      <>
                        <select value={captionPos} onChange={(e) => setCaptionPos(e.target.value as 'top' | 'center' | 'bottom')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                          <option value="top">Top</option>
                          <option value="center">Center</option>
                          <option value="bottom">Bottom</option>
                        </select>
                        <div className="flex items-center gap-3">
                          <input type="color" value={captionColor} onChange={(e) => setCaptionColor(e.target.value)} className="h-8 w-12 cursor-pointer rounded" />
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={captionStroke} onChange={(e) => setCaptionStroke(e.target.checked)} />
                            Outline stroke
                          </label>
                        </div>
                      </>
                    )}
                  </>
                )}

                {tool.id === 'image-converter' && (
                  <select value={convFmt} onChange={(e) => setConvFmt(e.target.value as typeof convFmt)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="webp">Convert to WebP</option>
                    <option value="png">Convert to PNG</option>
                    <option value="jpg">Convert to JPG</option>
                    <option value="gif">Convert to GIF</option>
                    <option value="bmp">Convert to BMP</option>
                  </select>
                )}

                {tool.id === 'heic-converter' && (
                  <select value={heicFmt} onChange={(e) => setHeicFmt(e.target.value as typeof heicFmt)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="image/jpeg">Convert to JPG</option>
                    <option value="image/png">Convert to PNG</option>
                    <option value="image/gif">Convert to GIF</option>
                  </select>
                )}

                {tool.id === 'svg-converter' && (
                  <>
                    <select value={svgTarget} onChange={(e) => setSvgTarget(e.target.value as typeof svgTarget)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="png">SVG to PNG</option>
                      <option value="jpg">SVG to JPG</option>
                      <option value="webp">SVG to WebP</option>
                      <option value="svg">Raster Image to SVG</option>
                    </select>
                    {svgTarget !== 'svg' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Render Scale ({svgScale}x)</label>
                        <input type="range" min={1} max={6} value={svgScale} onChange={(e) => setSvgScale(Number(e.target.value))} className="w-full" />
                      </div>
                    )}
                  </>
                )}

                {tool.id === 'gif-to-bitmap' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Width (px)</label>
                        <input type="number" value={oledW} onChange={(e) => setOledW(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Height (px)</label>
                        <input type="number" value={oledH} onChange={(e) => setOledH(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Threshold ({oledThresh})</label>
                      <input type="range" min={10} max={245} value={oledThresh} onChange={(e) => setOledThresh(Number(e.target.value))} className="w-full" />
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={oledInvert} onChange={(e) => setOledInvert(e.target.checked)} />
                      Invert pixels
                    </label>
                  </>
                )}

                {tool.id === 'video-speed-mute' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Playback Speed ({vidSpeed}x)</label>
                      <input type="range" min={0.5} max={2} step={0.25} value={vidSpeed} onChange={(e) => setVidSpeed(Number(e.target.value))} className="w-full" />
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={vidMute} onChange={(e) => setVidMute(e.target.checked)} />
                      Remove audio track (Mute video)
                    </label>
                  </>
                )}

                {tool.id === 'images-to-video' && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Seconds per Image ({slideSec}s)</label>
                    <input type="range" min={0.5} max={5} step={0.5} value={slideSec} onChange={(e) => setSlideSec(Number(e.target.value))} className="w-full" />
                  </div>
                )}

                {tool.id === 'audio-cut-fade' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Volume ({audioVol}%)</label>
                      <input type="range" min={10} max={250} value={audioVol} onChange={(e) => setAudioVol(Number(e.target.value))} className="w-full" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Fade In (s)</label>
                        <input type="number" step="0.1" min={0} value={fadeIn} onChange={(e) => setFadeIn(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Fade Out (s)</label>
                        <input type="number" step="0.1" min={0} value={fadeOut} onChange={(e) => setFadeOut(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                    </div>
                  </>
                )}

                {tool.id === 'audio-speed-waveform' && (
                  <>
                    <select value={audioMode} onChange={(e) => setAudioMode(e.target.value as 'speed' | 'waveform')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="waveform">Render Waveform PNG Image</option>
                      <option value="speed">Change Speed / Pitch (WAV)</option>
                    </select>
                    {audioMode === 'waveform' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Waveform Color</label>
                        <input type="color" value={waveColor} onChange={(e) => setWaveColor(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
                      </div>
                    )}
                  </>
                )}

                {tool.id === 'qr-generator' && (
                  <>
                    <input type="text" value={qrText} onChange={(e) => setQrText(e.target.value)} placeholder="URL or text" className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700" />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Size (px)</label>
                        <input type="number" value={qrSize} onChange={(e) => setQrSize(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Format</label>
                        <select value={qrFmt} onChange={(e) => setQrFmt(e.target.value as 'png' | 'svg')} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                          <option value="png">PNG</option>
                          <option value="svg">SVG</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Foreground</label>
                        <input type="color" value={qrDark} onChange={(e) => setQrDark(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Background</label>
                        <input type="color" value={qrLight} onChange={(e) => setQrLight(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
                      </div>
                    </div>
                  </>
                )}

                {tool.id === 'barcode-generator' && (
                  <>
                    <input type="text" value={barcodeVal} onChange={(e) => setBarcodeVal(e.target.value)} placeholder="Barcode value" className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 font-mono dark:border-zinc-700" />
                    <select value={barcodeFmt} onChange={(e) => setBarcodeFmt(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="CODE128">CODE128 (Alphanumeric)</option>
                      <option value="CODE39">CODE39</option>
                      <option value="EAN13">EAN-13 (12-13 digits)</option>
                      <option value="UPC">UPC (11-12 digits)</option>
                    </select>
                  </>
                )}

                {tool.id === 'collage-passport' && (
                  <>
                    <select value={collageMode} onChange={(e) => setCollageMode(e.target.value as 'collage' | 'passport')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="collage">Photo Collage Grid</option>
                      <option value="passport">Passport Photo Sheet (6x 2x2")</option>
                    </select>
                    {collageMode === 'collage' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-zinc-500">Columns</label>
                          <input type="number" min={1} max={6} value={collageCols} onChange={(e) => setCollageCols(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                        </div>
                        <div>
                          <label className="mb-1 block text-zinc-500">Gap (px)</label>
                          <input type="number" min={0} max={60} value={collageGap} onChange={(e) => setCollageGap(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {tool.id === 'bulk-rename' && (
                  <>
                    <input type="text" value={renamePrefix} onChange={(e) => setRenamePrefix(e.target.value)} placeholder="Prefix (e.g. photo_)" className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                    <input type="text" value={renameSuffix} onChange={(e) => setRenameSuffix(e.target.value)} placeholder="Suffix (e.g. _v2)" className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                    <div className="grid grid-cols-2 gap-2">
                      <input type="text" value={renameFind} onChange={(e) => setRenameFind(e.target.value)} placeholder="Find (regex)" className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      <input type="text" value={renameReplace} onChange={(e) => setRenameReplace(e.target.value)} placeholder="Replace" className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={renameNum} onChange={(e) => setRenameNum(e.target.checked)} />
                      Append sequential numbering (_001)
                    </label>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={processing || !canRun}
                onClick={handleRun}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
              >
                {processing && <Loader2 className="h-4 w-4 animate-spin" />}
                {processing ? `Processing (${progress}%)` : `Run ${tool.name}`}
              </button>

              {processing && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div className="h-full bg-indigo-600 transition-all duration-300" style={{ width: `${progress}%` }} />
                </div>
              )}

              {error && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                  {error}
                </div>
              )}

              {output && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> Complete
                  </div>
                  {output.summary && (
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{output.summary}</p>
                  )}
                  {output.blob && output.filename && (
                    <button
                      type="button"
                      onClick={() => downloadBlob(output.blob!, output.filename!)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download {output.filename} ({formatBytes(output.blob.size)})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
