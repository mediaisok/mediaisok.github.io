import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  Trash2
} from 'lucide-react';
import type { MediaOutput, ToolDefinition, ToolId } from '../types/tools';
import { DropZone } from './DropZone';
import { InteractiveCropBox } from './InteractiveCropBox';
import { VisualTrimTimeline } from './VisualTrimTimeline';
import { canvasToBlob, downloadBlob, formatBytes, loadImageFromFile } from '../lib/mediaUtils';
import type { CensorRegion, FilterSettings } from '../lib/engines/effectsAndConvertEngine';

const TextToolsPanel = lazy(() => import('./TextToolsPanel').then((m) => ({ default: m.TextToolsPanel })));
const ScreenRecorderPanel = lazy(() => import('./ScreenRecorderPanel').then((m) => ({ default: m.ScreenRecorderPanel })));
const ColorPickerPanel = lazy(() => import('./ColorPickerPanel').then((m) => ({ default: m.ColorPickerPanel })));
const GifFrameEditorPanel = lazy(() => import('./GifFrameEditorPanel').then((m) => ({ default: m.GifFrameEditorPanel })));
const QrScannerPanel = lazy(() => import('./QrScannerPanel').then((m) => ({ default: m.QrScannerPanel })));
const ScreenshotBeautifierPanel = lazy(() => import('./ScreenshotBeautifierPanel').then((m) => ({ default: m.ScreenshotBeautifierPanel })));
const OcrPanel = lazy(() => import('./OcrPanel').then((m) => ({ default: m.OcrPanel })));
const AudioRecorderPanel = lazy(() => import('./AudioRecorderPanel').then((m) => ({ default: m.AudioRecorderPanel })));
const CircleCropPanel = lazy(() => import('./CircleCropPanel').then((m) => ({ default: m.CircleCropPanel })));
const PhotoAnnotatorPanel = lazy(() => import('./PhotoAnnotatorPanel').then((m) => ({ default: m.PhotoAnnotatorPanel })));
const MemeGeneratorPanel = lazy(() => import('./MemeGeneratorPanel').then((m) => ({ default: m.MemeGeneratorPanel })));
const SubtitlesPanel = lazy(() => import('./SubtitlesPanel').then((m) => ({ default: m.SubtitlesPanel })));
const WebcamBoothPanel = lazy(() => import('./WebcamBoothPanel').then((m) => ({ default: m.WebcamBoothPanel })));
const WhisperTranscribePanel = lazy(() => import('./WhisperTranscribePanel').then((m) => ({ default: m.WhisperTranscribePanel })));

interface MediaWorkspaceProps {
  tool: ToolDefinition;
  initialFiles?: File[];
  onBack: () => void;
  onChainTool: (toolId: ToolId, files: File[]) => void;
}

const CHAIN_SUGGESTIONS: Record<string, { id: ToolId; label: string }[]> = {
  gif: [
    { id: 'gif-optimize', label: 'Optimize GIF' },
    { id: 'crop', label: 'Crop' },
    { id: 'resize', label: 'Resize' },
    { id: 'add-text', label: 'Add Text' },
    { id: 'gif-frame-editor', label: 'Frame Editor' },
    { id: 'reverse', label: 'Reverse' }
  ],
  image: [
    { id: 'image-compress', label: 'Compress' },
    { id: 'crop', label: 'Crop' },
    { id: 'circle-crop', label: 'Circle Crop' },
    { id: 'photo-annotator', label: 'Annotate' },
    { id: 'meme-generator', label: 'Meme' },
    { id: 'square-fit', label: 'Square Fit' },
    { id: 'screenshot-beautifier', label: 'Beautify' }
  ],
  video: [
    { id: 'video-compress', label: 'Compress Video' },
    { id: 'video-to-gif', label: 'Video to GIF' },
    { id: 'video-crop', label: 'Crop Video' },
    { id: 'video-cut', label: 'Cut Video' },
    { id: 'video-to-audio', label: 'Extract Audio' }
  ],
  audio: [
    { id: 'audio-eq-denoise', label: 'EQ / Bass Boost' },
    { id: 'audio-cut-fade', label: 'Cut / Fade' },
    { id: 'audio-converter', label: 'Convert Format' },
    { id: 'audio-to-video', label: 'Audiogram' },
    { id: 'audio-transcribe', label: 'Transcribe' }
  ]
};

export const MediaWorkspace: React.FC<MediaWorkspaceProps> = ({
  tool,
  initialFiles,
  onBack,
  onChainTool
}) => {
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [previewSrc, setPreviewSrc] = useState('');
  const [mediaDuration, setMediaDuration] = useState(10);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [output, setOutput] = useState<MediaOutput | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);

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
  const [bgRemoveMode, setBgRemoveMode] = useState<'solid' | 'ai'>('solid');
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
  const [apngMode, setApngMode] = useState<'to-apng' | 'apng-webp-to-gif' | 'split-zip'>('to-apng');
  const [apngColors, setApngColors] = useState(0);
  const [heicFmt, setHeicFmt] = useState<'image/jpeg' | 'image/png' | 'image/gif'>('image/jpeg');
  const [svgTarget, setSvgTarget] = useState<'png' | 'jpg' | 'webp' | 'svg'>('png');
  const [svgScale, setSvgScale] = useState(2);
  const [oledW, setOledW] = useState(128);
  const [oledH, setOledH] = useState(64);
  const [oledThresh, setOledThresh] = useState(128);
  const [oledInvert, setOledInvert] = useState(false);

  // Video & Audio
  const [vidFormat, setVidFormat] = useState<'webm' | 'mp4'>('webm');
  const [audioFormat, setAudioFormat] = useState<'wav' | 'mp3'>('mp3');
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

  // Pro Media Tools state
  const [vidTargetMb, setVidTargetMb] = useState(10);
  const [vidMaxH, setVidMaxH] = useState(720);
  const [vidLoopMode, setVidLoopMode] = useState<'loop' | 'reverse'>('loop');
  const [vidLoopCount, setVidLoopCount] = useState(3);
  const [vidAudioFile, setVidAudioFile] = useState<File | null>(null);
  const [vidOrigVol, setVidOrigVol] = useState(30);
  const [vidMusicVol, setVidMusicVol] = useState(100);
  const [convKbps, setConvKbps] = useState(192);
  const [convSampleRate, setConvSampleRate] = useState(0);
  const [convChannels, setConvChannels] = useState<'keep' | 'mono' | 'stereo'>('keep');
  const [eqBass, setEqBass] = useState(6);
  const [eqLowMid, setEqLowMid] = useState(0);
  const [eqMid, setEqMid] = useState(0);
  const [eqHighMid, setEqHighMid] = useState(2);
  const [eqTreble, setEqTreble] = useState(2);
  const [eqHighPass, setEqHighPass] = useState(0);
  const [eqCompress, setEqCompress] = useState(false);
  const [audioRevMode, setAudioRevMode] = useState<'reverse' | 'loop' | 'ringtone'>('reverse');
  const [audioLoops, setAudioLoops] = useState(3);
  const [audioXfade, setAudioXfade] = useState(0.5);
  const [audiogramCover, setAudiogramCover] = useState<File | null>(null);
  const [audiogramBg, setAudiogramBg] = useState('#09090b');
  const [audiogramAccent, setAudiogramAccent] = useState('#6366f1');
  const [audiogramStyle, setAudiogramStyle] = useState<'bars' | 'wave'>('bars');
  const [audiogramAspect, setAudiogramAspect] = useState<'16:9' | '1:1' | '9:16'>('16:9');
  const [audiogramTitle, setAudiogramTitle] = useState('');
  const [bokehBlur, setBokehBlur] = useState(14);
  const [bokehColorSplash, setBokehColorSplash] = useState(false);
  const [sqAspect, setSqAspect] = useState<'1:1' | '4:5' | '9:16' | '16:9'>('1:1');
  const [sqFill, setSqFill] = useState<'blur' | 'solid' | 'polaroid'>('blur');
  const [sqBgColor, setSqBgColor] = useState('#ffffff');
  const [sqPadding, setSqPadding] = useState(4);
  const [splitGridRows, setSplitGridRows] = useState(3);
  const [splitGridCols, setSplitGridCols] = useState(3);
  const [targetDpi, setTargetDpi] = useState(300);

  useEffect(() => {
    setFiles(initialFiles ?? []);
  }, [tool.id, initialFiles]);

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

  const chainBlobToTool = (targetId: ToolId, blob: Blob, filename: string) => {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    onChainTool(targetId, [file]);
  };

  // Special self-contained tool panels (lazy-loaded)
  const renderStandalone = () => {
    let panel: React.ReactNode = null;
    if (tool.id === 'text-transform' || tool.id === 'text-diff' || tool.id === 'text-encode') {
      panel = <TextToolsPanel mode={tool.id} />;
    } else if (tool.id === 'screen-recorder') {
      panel = <ScreenRecorderPanel />;
    } else if (tool.id === 'color-picker') {
      panel = <ColorPickerPanel />;
    } else if (tool.id === 'gif-frame-editor') {
      panel = (
        <GifFrameEditorPanel
          initialFiles={initialFiles}
          onChainOutput={(b, name) => chainBlobToTool('gif-optimize', b, name)}
        />
      );
    } else if (tool.id === 'qr-scanner') {
      panel = <QrScannerPanel initialFiles={initialFiles} />;
    } else if (tool.id === 'screenshot-beautifier') {
      panel = (
        <ScreenshotBeautifierPanel
          initialFiles={initialFiles}
          onChainOutput={(b, name) => chainBlobToTool('image-compress', b, name)}
        />
      );
    } else if (tool.id === 'image-ocr') {
      panel = <OcrPanel initialFiles={initialFiles} />;
    } else if (tool.id === 'audio-recorder') {
      panel = (
        <AudioRecorderPanel
          onChainOutput={(b, name) => chainBlobToTool('audio-cut-fade', b, name)}
        />
      );
    } else if (tool.id === 'circle-crop') {
      panel = (
        <CircleCropPanel
          initialFiles={initialFiles}
          onChainOutput={(b, name) => chainBlobToTool('image-compress', b, name)}
        />
      );
    } else if (tool.id === 'photo-annotator') {
      panel = (
        <PhotoAnnotatorPanel
          initialFiles={initialFiles}
          onChainOutput={(b, name) => chainBlobToTool('screenshot-beautifier', b, name)}
        />
      );
    } else if (tool.id === 'meme-generator') {
      panel = (
        <MemeGeneratorPanel
          initialFiles={initialFiles}
          onChainOutput={(b, name) =>
            chainBlobToTool(b.type === 'image/gif' ? 'gif-optimize' : 'image-compress', b, name)
          }
        />
      );
    } else if (tool.id === 'video-subtitles') {
      panel = <SubtitlesPanel />;
    } else if (tool.id === 'webcam-booth') {
      panel = (
        <WebcamBoothPanel
          onChainOutput={(b, name) => chainBlobToTool('circle-crop', b, name)}
        />
      );
    } else if (tool.id === 'audio-transcribe') {
      panel = <WhisperTranscribePanel initialFiles={initialFiles} />;
    }
    if (!panel) return null;
    return (
      <Suspense
        fallback={
          <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white py-16 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tool...
          </div>
        }
      >
        {panel}
      </Suspense>
    );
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
        case 'gif-maker': {
          const { makeGifFromImages } = await import('../lib/engines/gifEngine');
          res = await makeGifFromImages(files, gifDelay, gifWidth, gifLoops, setProgress);
          break;
        }
        case 'video-to-gif': {
          const { videoToGif } = await import('../lib/engines/gifEngine');
          res = await videoToGif(f, startSec, endSec, fps, gifWidth, setProgress);
          break;
        }
        case 'gif-to-video': {
          const { gifToVideo } = await import('../lib/engines/gifEngine');
          res = await gifToVideo(f, setProgress);
          break;
        }
        case 'gif-analyzer': {
          const { analyzeGif } = await import('../lib/engines/gifEngine');
          res = await analyzeGif(f);
          setProgress(100);
          break;
        }
        case 'combine-gifs': {
          const { combineGifs } = await import('../lib/engines/gifEngine');
          res = await combineGifs(files, combineDir, setProgress);
          break;
        }
        case 'resize': {
          const { resizeMediaBatch } = await import('../lib/engines/gifEngine');
          res = await resizeMediaBatch(files, resizeW, resizeH, pixelScaling, setProgress);
          break;
        }
        case 'upscale': {
          const { resizeMedia } = await import('../lib/engines/gifEngine');
          res = await resizeMedia(f, resizeW * upscaleFactor, resizeH * upscaleFactor, pixelScaling, setProgress);
          break;
        }
        case 'crop': {
          const { cropMedia } = await import('../lib/engines/gifEngine');
          res = await cropMedia(f, cropMargins, setProgress);
          break;
        }
        case 'rotate': {
          const { rotateFlipMedia } = await import('../lib/engines/gifEngine');
          res = await rotateFlipMedia(f, rotAngle, flipH, flipV, setProgress);
          break;
        }
        case 'cut-gif': {
          const { cutGifDuration } = await import('../lib/engines/gifEngine');
          res = await cutGifDuration(f, cutStartFrame, cutEndFrame, setProgress);
          break;
        }
        case 'speed': {
          const { changeGifSpeed } = await import('../lib/engines/gifEngine');
          res = await changeGifSpeed(f, speedMult, setProgress);
          break;
        }
        case 'reverse': {
          const { reverseOrBoomerangGif } = await import('../lib/engines/gifEngine');
          res = await reverseOrBoomerangGif(f, boomerang, setProgress);
          break;
        }
        case 'loop-extend': {
          const { loopOrExtendGif } = await import('../lib/engines/gifEngine');
          res = await loopOrExtendGif(f, gifLoops, repeatCycles, setProgress);
          break;
        }
        case 'effects': {
          const { applyEffects } = await import('../lib/engines/effectsAndConvertEngine');
          res = await applyEffects(f, filters, setProgress);
          break;
        }
        case 'censor': {
          const { applyCensor } = await import('../lib/engines/effectsAndConvertEngine');
          res = await applyCensor(f, censorRegions, censorStyle, censorStrength, setProgress);
          break;
        }
        case 'round-reflection': {
          const { applyRoundOrReflection } = await import('../lib/engines/effectsAndConvertEngine');
          res = await applyRoundOrReflection(f, roundMode, roundRadius, setProgress);
          break;
        }
        case 'bg-remove': {
          const eng = await import('../lib/engines/effectsAndConvertEngine');
          res = bgRemoveMode === 'ai'
            ? await eng.removeBackgroundAi(f, setProgress)
            : await eng.removeSolidBackground(f, bgColor, bgTolerance, setProgress);
          break;
        }
        case 'overlay': {
          if (!overlayFile) throw new Error('Upload a watermark/overlay image in Settings first.');
          const { applyImageOverlayBatch } = await import('../lib/engines/effectsAndConvertEngine');
          res = await applyImageOverlayBatch(files, overlayFile, overlayPos, overlayScale, overlayOpacity, setProgress);
          break;
        }
        case 'pixel-halftone': {
          const { applyPixelOrHalftone } = await import('../lib/engines/effectsAndConvertEngine');
          res = await applyPixelOrHalftone(f, pixelMode, pixelCell, setProgress);
          break;
        }
        case 'static-to-gif': {
          const { staticImageToAnimatedGif } = await import('../lib/engines/gifEngine');
          res = await staticImageToAnimatedGif(f, staticMotion, staticFrames, setProgress);
          break;
        }
        case 'shuffle-frames': {
          const { shuffleGifFrames } = await import('../lib/engines/gifEngine');
          res = await shuffleGifFrames(f, setProgress);
          break;
        }
        case 'gif-optimize': {
          const { optimizeGif } = await import('../lib/engines/gifEngine');
          res = await optimizeGif(f, optColors, optDropNth, optScale, setProgress);
          break;
        }
        case 'target-size': {
          const { compressToTargetKb } = await import('../lib/engines/effectsAndConvertEngine');
          res = await compressToTargetKb(f, targetKb, setProgress);
          break;
        }
        case 'image-compress': {
          const { compressImagesBatch } = await import('../lib/engines/effectsAndConvertEngine');
          res = await compressImagesBatch(files, compressFmt, compressQuality, setProgress);
          break;
        }
        case 'svg-optimize': {
          const { optimizeSvg } = await import('../lib/engines/effectsAndConvertEngine');
          res = await optimizeSvg(f);
          setProgress(100);
          break;
        }
        case 'split-frames': {
          const { splitGifToFrames } = await import('../lib/engines/gifEngine');
          res = await splitGifToFrames(f, splitFmt, setProgress);
          break;
        }
        case 'gif-to-sprite': {
          const { gifToSpriteSheet } = await import('../lib/engines/gifEngine');
          res = await gifToSpriteSheet(f, spriteCols, spriteSpacing, setProgress);
          break;
        }
        case 'sprite-cutter': {
          const { cutSpriteSheet } = await import('../lib/engines/gifEngine');
          res = await cutSpriteSheet(f, spriteCols, spriteRows, spriteOutMode, gifDelay, setProgress);
          break;
        }
        case 'add-text': {
          const { addTextOrWhiteCaption } = await import('../lib/engines/effectsAndConvertEngine');
          res = await addTextOrWhiteCaption(f, 'overlay', captionText, captionSize, captionColor, captionPos, captionStroke, setProgress);
          break;
        }
        case 'white-caption': {
          const { addTextOrWhiteCaption } = await import('../lib/engines/effectsAndConvertEngine');
          res = await addTextOrWhiteCaption(f, 'white-caption', captionText, captionSize, '#111827', 'top', false, setProgress);
          break;
        }
        case 'image-converter': {
          const { convertImagesBatch } = await import('../lib/engines/effectsAndConvertEngine');
          res = await convertImagesBatch(files, convFmt, compressQuality, setProgress);
          break;
        }
        case 'animated-webp-apng': {
          const { convertOrSplitAnimatedFormat } = await import('../lib/advancedEncoders');
          res = await convertOrSplitAnimatedFormat(files, apngMode, gifDelay, apngColors, setProgress);
          break;
        }
        case 'heic-converter': {
          const { convertHeicFiles } = await import('../lib/engines/effectsAndConvertEngine');
          res = await convertHeicFiles(files, heicFmt, setProgress);
          break;
        }
        case 'svg-converter': {
          const { convertSvgTool } = await import('../lib/engines/effectsAndConvertEngine');
          res = await convertSvgTool(f, svgTarget, svgScale);
          setProgress(100);
          break;
        }
        case 'favicon-ico': {
          const { generateFaviconBundle } = await import('../lib/engines/effectsAndConvertEngine');
          res = await generateFaviconBundle(f);
          setProgress(100);
          break;
        }
        case 'gif-to-bitmap': {
          const { imageToArduinoBitmap } = await import('../lib/engines/effectsAndConvertEngine');
          res = await imageToArduinoBitmap(f, oledW, oledH, oledThresh, oledInvert);
          setProgress(100);
          break;
        }
        case 'image-to-datauri': {
          const { imageToDataUri } = await import('../lib/engines/effectsAndConvertEngine');
          res = await imageToDataUri(f);
          setProgress(100);
          break;
        }
        case 'video-cut': {
          const { processVideoInBrowser } = await import('../lib/engines/videoAudioEngine');
          res = await processVideoInBrowser(f, { startSec, endSec, format: vidFormat }, setProgress);
          break;
        }
        case 'video-transform': {
          const { processVideoInBrowser } = await import('../lib/engines/videoAudioEngine');
          res = await processVideoInBrowser(
            f,
            {
              targetWidth: gifWidth,
              rotate: rotAngle,
              flipH,
              filter: vidFilterPreset === 'none' ? undefined : vidFilterPreset,
              format: vidFormat
            },
            setProgress
          );
          break;
        }
        case 'video-speed-mute': {
          const { processVideoInBrowser } = await import('../lib/engines/videoAudioEngine');
          res = await processVideoInBrowser(f, { speed: vidSpeed, mute: vidMute, format: vidFormat }, setProgress);
          break;
        }
        case 'video-to-frames': {
          const { videoToImageSequence } = await import('../lib/engines/videoAudioEngine');
          res = await videoToImageSequence(f, fps, splitFmt, 60, setProgress);
          break;
        }
        case 'video-screenshot': {
          const { captureVideoFrame } = await import('../lib/engines/videoAudioEngine');
          res = await captureVideoFrame(f, startSec, splitFmt);
          setProgress(100);
          break;
        }
        case 'images-to-video': {
          const { imagesToVideo } = await import('../lib/engines/videoAudioEngine');
          res = await imagesToVideo(files, slideSec, setProgress);
          break;
        }
        case 'video-to-audio': {
          const { extractAudioFromVideo } = await import('../lib/engines/videoAudioEngine');
          res = await extractAudioFromVideo(f, audioFormat);
          setProgress(100);
          break;
        }
        case 'audio-cut-fade': {
          const { cutAndFadeAudio } = await import('../lib/engines/videoAudioEngine');
          res = await cutAndFadeAudio(f, startSec, endSec, audioVol, fadeIn, fadeOut, audioFormat);
          setProgress(100);
          break;
        }
        case 'audio-merge': {
          const { mergeAudioFiles } = await import('../lib/engines/videoAudioEngine');
          res = await mergeAudioFiles(files, audioFormat);
          setProgress(100);
          break;
        }
        case 'audio-speed-waveform': {
          const { audioSpeedOrWaveform } = await import('../lib/engines/videoAudioEngine');
          res = await audioSpeedOrWaveform(f, audioMode, speedMult, waveColor, audioFormat);
          setProgress(100);
          break;
        }
        case 'qr-generator': {
          const { generateQrCode } = await import('../lib/engines/utilitiesEngine');
          res = await generateQrCode(qrText, qrSize, qrDark, qrLight, qrFmt);
          setProgress(100);
          break;
        }
        case 'barcode-generator': {
          const { generateBarcode } = await import('../lib/engines/utilitiesEngine');
          res = await generateBarcode(barcodeVal, barcodeFmt, true);
          setProgress(100);
          break;
        }
        case 'exif-tools': {
          const { inspectAndStripExifBatch } = await import('../lib/engines/utilitiesEngine');
          res = await inspectAndStripExifBatch(files, setProgress);
          break;
        }
        case 'compare-images': {
          if (files.length < 2) throw new Error('Upload 2 images to compare.');
          const { compareTwoImages } = await import('../lib/engines/utilitiesEngine');
          res = await compareTwoImages(files[0], files[1]);
          setProgress(100);
          break;
        }
        case 'collage-passport': {
          const { createCollageOrPassport } = await import('../lib/engines/utilitiesEngine');
          res = await createCollageOrPassport(files, collageMode, collageCols, collageGap);
          setProgress(100);
          break;
        }
        case 'bulk-rename': {
          const { bulkRenameToZip } = await import('../lib/engines/utilitiesEngine');
          res = await bulkRenameToZip(files, renamePrefix, renameSuffix, renameFind, renameReplace, renameNum);
          setProgress(100);
          break;
        }
        case 'video-compress': {
          const { compressVideoInBrowser } = await import('../lib/engines/proMediaEngine');
          res = await compressVideoInBrowser(f, { targetMb: vidTargetMb, maxHeight: vidMaxH, format: vidFormat }, setProgress);
          break;
        }
        case 'video-crop': {
          const { cropVideoInBrowser } = await import('../lib/engines/proMediaEngine');
          res = await cropVideoInBrowser(f, cropMargins, vidFormat, setProgress);
          break;
        }
        case 'video-merge': {
          const { mergeVideosInBrowser } = await import('../lib/engines/proMediaEngine');
          res = await mergeVideosInBrowser(files, setProgress);
          break;
        }
        case 'video-loop-reverse': {
          const { loopOrReverseVideoInBrowser } = await import('../lib/engines/proMediaEngine');
          res = await loopOrReverseVideoInBrowser(f, vidLoopMode, vidLoopCount, 20, setProgress);
          break;
        }
        case 'video-add-audio': {
          if (!vidAudioFile) throw new Error('Select a music/audio track in Settings first.');
          const { addOrReplaceVideoAudio } = await import('../lib/engines/proMediaEngine');
          res = await addOrReplaceVideoAudio(f, vidAudioFile, vidOrigVol, vidMusicVol, setProgress);
          break;
        }
        case 'audio-converter': {
          const { convertAudioBatch } = await import('../lib/engines/proMediaEngine');
          res = await convertAudioBatch(files, audioFormat, convKbps, convSampleRate, convChannels, setProgress);
          break;
        }
        case 'audio-eq-denoise': {
          const { applyAudioEqAndCleanup } = await import('../lib/engines/proMediaEngine');
          res = await applyAudioEqAndCleanup(
            f,
            {
              bass60: eqBass,
              lowMid230: eqLowMid,
              mid910: eqMid,
              highMid3600: eqHighMid,
              treble14000: eqTreble,
              highPassHz: eqHighPass,
              compress: eqCompress,
              format: audioFormat
            },
            setProgress
          );
          break;
        }
        case 'audio-reverse-loop': {
          const { reverseOrLoopAudio } = await import('../lib/engines/proMediaEngine');
          res = await reverseOrLoopAudio(f, audioRevMode, audioLoops, audioXfade, startSec, audioFormat, setProgress);
          break;
        }
        case 'audio-to-video': {
          const { createAudiogramVideo } = await import('../lib/engines/proMediaEngine');
          res = await createAudiogramVideo(
            f,
            audiogramCover,
            {
              bgColor: audiogramBg,
              accentColor: audiogramAccent,
              style: audiogramStyle,
              aspect: audiogramAspect,
              title: audiogramTitle
            },
            setProgress
          );
          break;
        }
        case 'blur-background': {
          const { applyAiBlurBackground } = await import('../lib/engines/proMediaEngine');
          res = await applyAiBlurBackground(f, bokehBlur, bokehColorSplash, setProgress);
          break;
        }
        case 'square-fit': {
          const { applySquareFitBatch } = await import('../lib/engines/proMediaEngine');
          res = await applySquareFitBatch(files, sqAspect, sqFill, sqBgColor, sqPadding, setProgress);
          break;
        }
        case 'photo-splitter': {
          const { splitPhotoGrid } = await import('../lib/engines/proMediaEngine');
          res = await splitPhotoGrid(f, splitGridRows, splitGridCols, splitFmt, setProgress);
          break;
        }
        case 'image-dpi': {
          const { changeImageDpiBatch } = await import('../lib/engines/proMediaEngine');
          res = await changeImageDpiBatch(files, targetDpi, setProgress);
          break;
        }
      }

      if (res) setOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCopyOutputImage = async () => {
    if (!output?.blob || !navigator.clipboard?.write) return;
    try {
      let pngBlob = output.blob;
      if (pngBlob.type !== 'image/png') {
        const img = await loadImageFromFile(new File([pngBlob], 'out', { type: pngBlob.type }));
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d')!.drawImage(img, 0, 0);
        pngBlob = await canvasToBlob(c, 'image/png');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedImg(true);
      setTimeout(() => setCopiedImg(false), 1500);
    } catch {
      // Clipboard write may be restricted
    }
  };

  const getChainTargets = () => {
    if (!output?.blob) return [];
    const t = output.blob.type;
    if (t === 'image/gif') return CHAIN_SUGGESTIONS.gif.filter((x) => x.id !== tool.id);
    if (t.startsWith('image/')) return CHAIN_SUGGESTIONS.image.filter((x) => x.id !== tool.id);
    if (t.startsWith('video/')) return CHAIN_SUGGESTIONS.video.filter((x) => x.id !== tool.id);
    if (t.startsWith('audio/')) return CHAIN_SUGGESTIONS.audio.filter((x) => x.id !== tool.id);
    return [];
  };

  const canRun = tool.noFileRequired
    ? true
    : tool.id === 'combine-gifs' || tool.id === 'compare-images' || tool.id === 'audio-merge' || tool.id === 'video-merge'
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
                  tool.id === 'video-crop' ? (
                    <div className="flex justify-center">
                      <InteractiveCropBox src={previewSrc} margins={cropMargins} onChange={setCropMargins} mediaType="video" />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <video
                        src={previewSrc}
                        controls
                        onLoadedMetadata={(e) => {
                          const d = Number(e.currentTarget.duration.toFixed(1));
                          if (d > 0) {
                            setMediaDuration(d);
                            setStartSec(0);
                            setEndSec(tool.id === 'video-to-gif' ? Math.min(d, 5) : d);
                          }
                        }}
                        onTimeUpdate={(e) => {
                          if (tool.id === 'video-screenshot') setStartSec(Number(e.currentTarget.currentTime.toFixed(2)));
                        }}
                        className="mx-auto max-h-[420px] rounded-lg bg-black"
                      />
                      {(tool.id === 'video-cut' || tool.id === 'video-to-gif') && (
                        <VisualTrimTimeline
                          duration={mediaDuration}
                          startSec={startSec}
                          endSec={endSec}
                          onChange={(s, e) => {
                            setStartSec(s);
                            setEndSec(e);
                          }}
                        />
                      )}
                    </div>
                  )
                ) : files[0]?.type.startsWith('audio/') ? (
                  <div className="space-y-3">
                    <audio
                      src={previewSrc}
                      controls
                      onLoadedMetadata={(e) => {
                        const d = Number(e.currentTarget.duration.toFixed(1));
                        if (d > 0) {
                          setMediaDuration(d);
                          setStartSec(0);
                          setEndSec(d);
                        }
                      }}
                      className="w-full"
                    />
                    {tool.id === 'audio-cut-fade' && (
                      <VisualTrimTimeline
                        duration={mediaDuration}
                        startSec={startSec}
                        endSec={endSec}
                        onChange={(s, e) => {
                          setStartSec(s);
                          setEndSec(e);
                        }}
                      />
                    )}
                  </div>
                ) : tool.id === 'crop' ? (
                  <div className="flex justify-center">
                    <InteractiveCropBox src={previewSrc} margins={cropMargins} onChange={setCropMargins} />
                  </div>
                ) : tool.id === 'photo-splitter' ? (
                  <div className="flex justify-center">
                    <div className="relative inline-block overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
                      <img src={previewSrc} alt="Grid preview" className="block max-h-[440px] w-auto" />
                      <div
                        className="pointer-events-none absolute inset-0 grid"
                        style={{
                          gridTemplateColumns: `repeat(${splitGridCols}, minmax(0, 1fr))`,
                          gridTemplateRows: `repeat(${splitGridRows}, minmax(0, 1fr))`
                        }}
                      >
                        {Array.from({ length: splitGridRows * splitGridCols }).map((_, i) => (
                          <div key={i} className="flex items-center justify-center border border-indigo-500/80 bg-indigo-500/5 font-mono text-xs font-bold text-white drop-shadow">
                            {i + 1}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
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
                    <select
                      value={bgRemoveMode}
                      onChange={(e) => setBgRemoveMode(e.target.value as 'solid' | 'ai')}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      <option value="solid">Fast Solid-Color Removal</option>
                      <option value="ai">Smart AI Removal (Local WASM)</option>
                    </select>
                    {bgRemoveMode === 'solid' ? (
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
                    ) : (
                      <p className="rounded-lg bg-zinc-50 p-2.5 text-[11px] text-zinc-500 dark:bg-zinc-950">
                        Downloads the open-source AI segmentation model once into your browser cache and processes complex photos locally.
                      </p>
                    )}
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

                {tool.id === 'animated-webp-apng' && (
                  <>
                    <select
                      value={apngMode}
                      onChange={(e) => setApngMode(e.target.value as typeof apngMode)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      <option value="to-apng">GIF / Images to Animated PNG (APNG)</option>
                      <option value="apng-webp-to-gif">APNG / Animated WebP to GIF</option>
                      <option value="split-zip">Split APNG / Animated WebP to Frames ZIP</option>
                    </select>
                    {apngMode === 'to-apng' && (
                      <>
                        <div>
                          <label className="mb-1 block text-zinc-500">Frame Delay (for multiple images, ms)</label>
                          <input type="number" min={20} step={10} value={gifDelay} onChange={(e) => setGifDelay(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                        </div>
                        <select
                          value={apngColors}
                          onChange={(e) => setApngColors(Number(e.target.value))}
                          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                        >
                          <option value={0}>Lossless 32-bit RGBA</option>
                          <option value={256}>256 Colors (Smaller)</option>
                          <option value={128}>128 Colors (Compact)</option>
                        </select>
                      </>
                    )}
                  </>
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

                {(tool.id === 'video-cut' || tool.id === 'video-transform' || tool.id === 'video-speed-mute') && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Video Export Format</label>
                    <select
                      value={vidFormat}
                      onChange={(e) => setVidFormat(e.target.value as 'webm' | 'mp4')}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      <option value="webm">WebM (With Audio)</option>
                      <option value="mp4">MP4 H.264 (Fast WebCodecs)</option>
                    </select>
                  </div>
                )}

                {(tool.id === 'video-to-audio' || tool.id === 'audio-cut-fade' || tool.id === 'audio-merge' || (tool.id === 'audio-speed-waveform' && audioMode === 'speed')) && (
                  <div>
                    <label className="mb-1 block text-zinc-500">Audio Format</label>
                    <select
                      value={audioFormat}
                      onChange={(e) => setAudioFormat(e.target.value as 'wav' | 'mp3')}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      <option value="mp3">MP3 (Compact 192kbps)</option>
                      <option value="wav">WAV (Lossless PCM)</option>
                    </select>
                  </div>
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

                {tool.id === 'video-compress' && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ['Discord (10MB)', 9.5, 720],
                        ['WhatsApp (16MB)', 15, 720],
                        ['Email (25MB)', 23, 1080]
                      ].map(([lbl, mb, h]) => (
                        <button
                          key={String(lbl)}
                          type="button"
                          onClick={() => {
                            setVidTargetMb(Number(mb));
                            setVidMaxH(Number(h));
                          }}
                          className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] hover:border-indigo-500 dark:border-zinc-700"
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Target Size (MB)</label>
                        <input type="number" step="0.5" min={0.5} value={vidTargetMb} onChange={(e) => setVidTargetMb(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Max Height</label>
                        <select value={vidMaxH} onChange={(e) => setVidMaxH(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                          <option value={0}>Original</option>
                          <option value={1080}>1080p</option>
                          <option value={720}>720p</option>
                          <option value={480}>480p</option>
                        </select>
                      </div>
                    </div>
                    <select value={vidFormat} onChange={(e) => setVidFormat(e.target.value as 'webm' | 'mp4')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="webm">WebM (With Audio)</option>
                      <option value="mp4">MP4 H.264 (Fast WebCodecs)</option>
                    </select>
                  </>
                )}

                {tool.id === 'video-crop' && (
                  <select value={vidFormat} onChange={(e) => setVidFormat(e.target.value as 'webm' | 'mp4')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="webm">WebM (With Audio)</option>
                    <option value="mp4">MP4 H.264 (Fast WebCodecs)</option>
                  </select>
                )}

                {tool.id === 'video-loop-reverse' && (
                  <>
                    <select value={vidLoopMode} onChange={(e) => setVidLoopMode(e.target.value as 'loop' | 'reverse')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="loop">Loop Video (Repeat Cycles)</option>
                      <option value="reverse">Reverse Video (Play Backwards)</option>
                    </select>
                    {vidLoopMode === 'loop' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Loop Count ({vidLoopCount}x)</label>
                        <input type="range" min={2} max={10} value={vidLoopCount} onChange={(e) => setVidLoopCount(Number(e.target.value))} className="w-full" />
                      </div>
                    )}
                  </>
                )}

                {tool.id === 'video-add-audio' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Music / Replacement Audio File</label>
                      <input type="file" accept="audio/*" onChange={(e) => setVidAudioFile(e.target.files?.[0] || null)} className="w-full" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Original Video Audio ({vidOrigVol}%)</label>
                      <input type="range" min={0} max={150} value={vidOrigVol} onChange={(e) => setVidOrigVol(Number(e.target.value))} className="w-full" />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Added Music Volume ({vidMusicVol}%)</label>
                      <input type="range" min={10} max={150} value={vidMusicVol} onChange={(e) => setVidMusicVol(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'audio-converter' && (
                  <>
                    <select value={audioFormat} onChange={(e) => setAudioFormat(e.target.value as 'mp3' | 'wav')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="mp3">Convert to MP3</option>
                      <option value="wav">Convert to WAV (Lossless)</option>
                    </select>
                    {audioFormat === 'mp3' && (
                      <select value={convKbps} onChange={(e) => setConvKbps(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value={128}>128 kbps (Compact)</option>
                        <option value={192}>192 kbps (Standard)</option>
                        <option value={320}>320 kbps (High Quality)</option>
                      </select>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <select value={convChannels} onChange={(e) => setConvChannels(e.target.value as typeof convChannels)} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value="keep">Keep Channels</option>
                        <option value="mono">Mono</option>
                        <option value="stereo">Stereo</option>
                      </select>
                      <select value={convSampleRate} onChange={(e) => setConvSampleRate(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value={0}>Original Hz</option>
                        <option value={44100}>44.1 kHz</option>
                        <option value={48000}>48 kHz</option>
                        <option value={22050}>22.05 kHz</option>
                      </select>
                    </div>
                  </>
                )}

                {tool.id === 'audio-eq-denoise' && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ['Bass Boost', 12, 4, 0, 0, 2, 0, true],
                        ['Vocal Clarity', -4, -2, 3, 6, 4, 100, true],
                        ['Podcast', -3, 0, 2, 5, 2, 90, true],
                        ['Lo-Fi', 4, 2, -2, -6, -10, 0, false],
                        ['Flat', 0, 0, 0, 0, 0, 0, false]
                      ].map(([name, b, lm, m, hm, t, hp, cmp]) => (
                        <button
                          key={String(name)}
                          type="button"
                          onClick={() => {
                            setEqBass(Number(b));
                            setEqLowMid(Number(lm));
                            setEqMid(Number(m));
                            setEqHighMid(Number(hm));
                            setEqTreble(Number(t));
                            setEqHighPass(Number(hp));
                            setEqCompress(Boolean(cmp));
                          }}
                          className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] hover:border-indigo-500 dark:border-zinc-700"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                    {(
                      [
                        ['Bass (60Hz)', eqBass, setEqBass],
                        ['Low-Mid (230Hz)', eqLowMid, setEqLowMid],
                        ['Mid (910Hz)', eqMid, setEqMid],
                        ['Presence (3.6kHz)', eqHighMid, setEqHighMid],
                        ['Treble (14kHz)', eqTreble, setEqTreble]
                      ] as const
                    ).map(([label, val, setter]) => (
                      <div key={label}>
                        <label className="flex justify-between text-zinc-500">
                          <span>{label}</span>
                          <span className="font-mono">{val > 0 ? `+${val}` : val} dB</span>
                        </label>
                        <input type="range" min={-12} max={18} value={val} onChange={(e) => setter(Number(e.target.value))} className="w-full" />
                      </div>
                    ))}
                    <div>
                      <label className="flex justify-between text-zinc-500">
                        <span>Rumble / Hum Filter (High-Pass)</span>
                        <span className="font-mono">{eqHighPass === 0 ? 'Off' : `${eqHighPass} Hz`}</span>
                      </label>
                      <input type="range" min={0} max={200} step={10} value={eqHighPass} onChange={(e) => setEqHighPass(Number(e.target.value))} className="w-full" />
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={eqCompress} onChange={(e) => setEqCompress(e.target.checked)} />
                      Volume leveling compressor
                    </label>
                    <select value={audioFormat} onChange={(e) => setAudioFormat(e.target.value as 'mp3' | 'wav')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="mp3">Export MP3</option>
                      <option value="wav">Export WAV</option>
                    </select>
                  </>
                )}

                {tool.id === 'audio-reverse-loop' && (
                  <>
                    <select value={audioRevMode} onChange={(e) => setAudioRevMode(e.target.value as typeof audioRevMode)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="reverse">Reverse Audio (Backwards)</option>
                      <option value="loop">Loop Track (With Crossfade)</option>
                      <option value="ringtone">30-Second Ringtone Maker</option>
                    </select>
                    {audioRevMode === 'loop' && (
                      <>
                        <div>
                          <label className="mb-1 block text-zinc-500">Loop Count ({audioLoops}x)</label>
                          <input type="range" min={2} max={10} value={audioLoops} onChange={(e) => setAudioLoops(Number(e.target.value))} className="w-full" />
                        </div>
                        <div>
                          <label className="mb-1 block text-zinc-500">Crossfade ({audioXfade}s)</label>
                          <input type="range" min={0} max={3} step={0.1} value={audioXfade} onChange={(e) => setAudioXfade(Number(e.target.value))} className="w-full" />
                        </div>
                      </>
                    )}
                    {audioRevMode === 'ringtone' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Start Timestamp (sec)</label>
                        <input type="number" min={0} step={0.5} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                      </div>
                    )}
                    <select value={audioFormat} onChange={(e) => setAudioFormat(e.target.value as 'mp3' | 'wav')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="mp3">Export MP3</option>
                      <option value="wav">Export WAV</option>
                    </select>
                  </>
                )}

                {tool.id === 'audio-to-video' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Optional Cover Image</label>
                      <input type="file" accept="image/*" onChange={(e) => setAudiogramCover(e.target.files?.[0] || null)} className="w-full" />
                    </div>
                    <input type="text" value={audiogramTitle} onChange={(e) => setAudiogramTitle(e.target.value)} placeholder="Track / Podcast Title (optional)" className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                    <div className="grid grid-cols-2 gap-2">
                      <select value={audiogramStyle} onChange={(e) => setAudiogramStyle(e.target.value as 'bars' | 'wave')} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value="bars">Frequency Bars</option>
                        <option value="wave">Oscilloscope Wave</option>
                      </select>
                      <select value={audiogramAspect} onChange={(e) => setAudiogramAspect(e.target.value as typeof audiogramAspect)} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value="16:9">16:9 YouTube</option>
                        <option value="1:1">1:1 Square</option>
                        <option value="9:16">9:16 Reels/Shorts</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-zinc-500">Background</span>
                        <input type="color" value={audiogramBg} onChange={(e) => setAudiogramBg(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-zinc-500">Visualizer Color</span>
                        <input type="color" value={audiogramAccent} onChange={(e) => setAudiogramAccent(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
                      </label>
                    </div>
                  </>
                )}

                {tool.id === 'blur-background' && (
                  <>
                    <div>
                      <label className="mb-1 block text-zinc-500">Background Blur ({bokehBlur}px)</label>
                      <input type="range" min={0} max={36} value={bokehBlur} onChange={(e) => setBokehBlur(Number(e.target.value))} className="w-full" />
                    </div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={bokehColorSplash} onChange={(e) => setBokehColorSplash(e.target.checked)} />
                      Color Splash (Black & White background)
                    </label>
                    <p className="rounded-lg bg-zinc-50 p-2.5 text-[11px] text-zinc-500 dark:bg-zinc-950">
                      Uses local AI foreground segmentation to keep your subject crisp while blurring or desaturating the background.
                    </p>
                  </>
                )}

                {tool.id === 'square-fit' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <select value={sqAspect} onChange={(e) => setSqAspect(e.target.value as typeof sqAspect)} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value="1:1">1:1 Square</option>
                        <option value="4:5">4:5 Instagram Portrait</option>
                        <option value="9:16">9:16 Story / Reels</option>
                        <option value="16:9">16:9 Widescreen</option>
                      </select>
                      <select value={sqFill} onChange={(e) => setSqFill(e.target.value as typeof sqFill)} className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                        <option value="blur">Blurred Fill</option>
                        <option value="solid">Solid Color Border</option>
                        <option value="polaroid">Polaroid Frame</option>
                      </select>
                    </div>
                    {sqFill === 'solid' && (
                      <div>
                        <label className="mb-1 block text-zinc-500">Border Color</label>
                        <input type="color" value={sqBgColor} onChange={(e) => setSqBgColor(e.target.value)} className="h-8 w-full cursor-pointer rounded" />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-zinc-500">Margin / Padding ({sqPadding}%)</label>
                      <input type="range" min={0} max={20} value={sqPadding} onChange={(e) => setSqPadding(Number(e.target.value))} className="w-full" />
                    </div>
                  </>
                )}

                {tool.id === 'photo-splitter' && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ['3x3 Grid', 3, 3],
                        ['3x1 Carousel', 1, 3],
                        ['2x1 Halves', 1, 2],
                        ['1x2 Vertical', 2, 1],
                        ['2x2 Quad', 2, 2]
                      ].map(([label, r, c]) => (
                        <button
                          key={String(label)}
                          type="button"
                          onClick={() => {
                            setSplitGridRows(Number(r));
                            setSplitGridCols(Number(c));
                          }}
                          className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] hover:border-indigo-500 dark:border-zinc-700"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-zinc-500">Rows</label>
                        <input type="number" min={1} max={10} value={splitGridRows} onChange={(e) => setSplitGridRows(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                      <div>
                        <label className="mb-1 block text-zinc-500">Columns</label>
                        <input type="number" min={1} max={10} value={splitGridCols} onChange={(e) => setSplitGridCols(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 dark:border-zinc-700" />
                      </div>
                    </div>
                    <select value={splitFmt} onChange={(e) => setSplitFmt(e.target.value as 'png' | 'jpeg')} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <option value="png">PNG (Lossless)</option>
                      <option value="jpeg">JPG (Smaller)</option>
                    </select>
                  </>
                )}

                {tool.id === 'image-dpi' && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {[72, 150, 300, 600].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setTargetDpi(d)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                            targetDpi === d
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : 'border border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          {d} DPI
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-500">Custom DPI</label>
                      <input type="number" min={36} max={2400} value={targetDpi} onChange={(e) => setTargetDpi(Number(e.target.value))} className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
                    </div>
                    {resizeW > 0 && resizeH > 0 && (
                      <p className="rounded-lg bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-500 dark:bg-zinc-950">
                        Print size at {targetDpi} DPI: {(resizeW / targetDpi).toFixed(2)}" x {(resizeH / targetDpi).toFixed(2)}"
                      </p>
                    )}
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
                    <div className="mt-3 space-y-2">
                      <button
                        type="button"
                        onClick={() => downloadBlob(output.blob!, output.filename!)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download {output.filename} ({formatBytes(output.blob.size)})
                      </button>

                      {output.previewType === 'image' && output.blob.type.startsWith('image/') && (
                        <button
                          type="button"
                          onClick={handleCopyOutputImage}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          {copiedImg ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedImg ? 'Copied to Clipboard' : 'Copy Image to Clipboard'}
                        </button>
                      )}

                      {getChainTargets().length > 0 && (
                        <div className="border-t border-emerald-200/70 pt-2.5 dark:border-emerald-900/40">
                          <p className="mb-1.5 text-[11px] font-medium text-zinc-500">Continue editing in:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {getChainTargets().map((target) => (
                              <button
                                key={target.id}
                                type="button"
                                onClick={() => chainBlobToTool(target.id, output.blob!, output.filename!)}
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-500 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-400"
                              >
                                {target.label}
                                <ArrowRight className="h-2.5 w-2.5" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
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
