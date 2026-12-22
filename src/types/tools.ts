export type ToolCategory =
  | 'all'
  | 'gif'
  | 'transform'
  | 'effects'
  | 'optimize'
  | 'split'
  | 'text-overlay'
  | 'converters'
  | 'video'
  | 'audio'
  | 'text-tools'
  | 'utilities';

export type ToolId =
  // GIF Tools
  | 'gif-maker'
  | 'gif-frame-editor'
  | 'video-to-gif'
  | 'screen-recorder'
  | 'gif-to-video'
  | 'gif-analyzer'
  | 'combine-gifs'
  // Transform
  | 'resize'
  | 'crop'
  | 'rotate'
  | 'cut-gif'
  | 'speed'
  | 'reverse'
  | 'loop-extend'
  | 'upscale'
  // Effects & Filters
  | 'effects'
  | 'censor'
  | 'round-reflection'
  | 'bg-remove'
  | 'overlay'
  | 'pixel-halftone'
  | 'static-to-gif'
  | 'shuffle-frames'
  | 'screenshot-beautifier'
  // Optimize & Compress
  | 'gif-optimize'
  | 'target-size'
  | 'image-compress'
  | 'svg-optimize'
  // Split & Frames
  | 'split-frames'
  | 'gif-to-sprite'
  | 'sprite-cutter'
  // Text & Overlay
  | 'add-text'
  | 'white-caption'
  // Format Converters
  | 'image-converter'
  | 'animated-webp-apng'
  | 'heic-converter'
  | 'svg-converter'
  | 'favicon-ico'
  | 'gif-to-bitmap'
  | 'image-to-datauri'
  // Video Tools
  | 'video-cut'
  | 'video-transform'
  | 'video-speed-mute'
  | 'video-to-frames'
  | 'video-screenshot'
  | 'images-to-video'
  // Audio Tools
  | 'audio-recorder'
  | 'video-to-audio'
  | 'audio-cut-fade'
  | 'audio-merge'
  | 'audio-speed-waveform'
  // Text Tools
  | 'image-ocr'
  | 'text-transform'
  | 'text-diff'
  | 'text-encode'
  // Utilities
  | 'qr-generator'
  | 'qr-scanner'
  | 'barcode-generator'
  | 'exif-tools'
  | 'compare-images'
  | 'color-picker'
  | 'collage-passport'
  | 'bulk-rename';

export interface ToolDefinition {
  id: ToolId;
  name: string;
  description: string;
  category: Exclude<ToolCategory, 'all'>;
  accept: string;
  multiple?: boolean;
  icon: string;
  noFileRequired?: boolean;
}

export interface CategoryDefinition {
  id: ToolCategory;
  label: string;
}

export const CATEGORIES: CategoryDefinition[] = [
  { id: 'all', label: 'All' },
  { id: 'gif', label: 'GIF' },
  { id: 'transform', label: 'Transform' },
  { id: 'effects', label: 'Effects' },
  { id: 'optimize', label: 'Optimize' },
  { id: 'split', label: 'Split & Frames' },
  { id: 'text-overlay', label: 'Text & Caption' },
  { id: 'converters', label: 'Converters' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'text-tools', label: 'Text Tools' },
  { id: 'utilities', label: 'Utilities' }
];

export const TOOLS: ToolDefinition[] = [
  // GIF Tools
  { id: 'gif-maker', name: 'GIF Maker', description: 'Combine multiple images into a smooth animated GIF with custom frame delays.', category: 'gif', accept: 'image/*', multiple: true, icon: 'Film' },
  { id: 'gif-frame-editor', name: 'GIF Frame Editor', description: 'Reorder, delete, duplicate, and tune per-frame delays visually; export GIF or APNG.', category: 'gif', accept: 'image/*', multiple: true, icon: 'ListVideo', noFileRequired: true },
  { id: 'video-to-gif', name: 'Video to GIF', description: 'Convert MP4, WebM, or MOV video clips into crisp animated GIFs.', category: 'gif', accept: 'video/*', icon: 'Clapperboard' },
  { id: 'screen-recorder', name: 'Screen Recorder', description: 'Record your screen or window and export directly as WebM or GIF.', category: 'gif', accept: '', icon: 'Monitor', noFileRequired: true },
  { id: 'gif-to-video', name: 'GIF to Video', description: 'Convert animated GIFs into lightweight WebM/MP4 video files.', category: 'gif', accept: '.gif,image/gif', icon: 'Video' },
  { id: 'gif-analyzer', name: 'GIF Analyzer', description: 'Inspect frame count, dimensions, duration, FPS, and per-frame timing.', category: 'gif', accept: '.gif,image/gif', icon: 'Activity' },
  { id: 'combine-gifs', name: 'Combine GIFs', description: 'Merge two or more animated GIFs side-by-side or stacked vertically.', category: 'gif', accept: '.gif,image/gif', multiple: true, icon: 'Columns2' },

  // Transform
  { id: 'resize', name: 'Resize', description: 'Resize single or batch images and GIFs with exact dimensions or percentage.', category: 'transform', accept: 'image/*', multiple: true, icon: 'Maximize2' },
  { id: 'crop', name: 'Crop', description: 'Trim images or animated GIFs cleanly with adjustable crop margins.', category: 'transform', accept: 'image/*', icon: 'Crop' },
  { id: 'rotate', name: 'Rotate & Flip', description: 'Rotate 90/180/270 degrees or flip horizontally/vertically (images & GIFs).', category: 'transform', accept: 'image/*', icon: 'RotateCw' },
  { id: 'cut-gif', name: 'Cut GIF Duration', description: 'Trim the start and end frame range of any animated GIF.', category: 'transform', accept: '.gif,image/gif', icon: 'Scissors' },
  { id: 'speed', name: 'Animation Speed', description: 'Speed up or slow down animated GIFs with a simple multiplier.', category: 'transform', accept: '.gif,image/gif', icon: 'Gauge' },
  { id: 'reverse', name: 'Reverse & Boomerang', description: 'Reverse GIF frame order or create seamless ping-pong loops.', category: 'transform', accept: '.gif,image/gif', icon: 'Rewind' },
  { id: 'loop-extend', name: 'Loop & Extend GIF', description: 'Change GIF loop count or repeat cycles to extend playback duration.', category: 'transform', accept: '.gif,image/gif', icon: 'Repeat' },
  { id: 'upscale', name: 'Upscale & Enlarge', description: 'Enlarge images 2x to 4x with crisp smoothing or pixel-art scaling.', category: 'transform', accept: 'image/*', icon: 'ZoomIn' },

  // Effects & Filters
  { id: 'effects', name: 'Effects & Filters', description: 'Apply grayscale, sepia, invert, brightness, contrast, blur, and vignette.', category: 'effects', accept: 'image/*', icon: 'SlidersHorizontal' },
  { id: 'censor', name: 'Censor (Blur / Pixelate)', description: 'Click and drag to pixelate, blur, or black out areas on images or GIFs.', category: 'effects', accept: 'image/*', icon: 'EyeOff' },
  { id: 'round-reflection', name: 'Round Corners & Reflection', description: 'Add smooth rounded corners or a clean bottom reflection.', category: 'effects', accept: 'image/*', icon: 'Square' },
  { id: 'bg-remove', name: 'Background Remover', description: 'Remove backgrounds using fast solid-color tolerance or local AI model.', category: 'effects', accept: 'image/*', icon: 'Eraser' },
  { id: 'overlay', name: 'Add Overlay / Watermark', description: 'Stamp a logo or watermark onto single or batch photos and animated GIFs.', category: 'effects', accept: 'image/*', multiple: true, icon: 'Stamp' },
  { id: 'pixel-halftone', name: 'Pixel Art & Halftone', description: 'Transform photos or GIFs into retro pixel art or dot-screen halftone.', category: 'effects', accept: 'image/*', icon: 'Grid3x3' },
  { id: 'static-to-gif', name: 'Static Image to GIF', description: 'Animate any still photo with zoom, pulse, pan, spin, or glitch motion.', category: 'effects', accept: 'image/*', icon: 'Sparkles' },
  { id: 'shuffle-frames', name: 'Shuffle GIF Frames', description: 'Randomize the frame playback order of an animated GIF.', category: 'effects', accept: '.gif,image/gif', icon: 'Shuffle' },
  { id: 'screenshot-beautifier', name: 'Screenshot Beautifier', description: 'Frame screenshots with gradients, shadows, window chrome, and aspect presets.', category: 'effects', accept: 'image/*', icon: 'MonitorSmartphone', noFileRequired: true },

  // Optimize & Compress
  { id: 'gif-optimize', name: 'GIF Optimizer', description: 'Shrink GIF file size via palette reduction, frame dropping, and scaling.', category: 'optimize', accept: '.gif,image/gif', icon: 'Minimize2' },
  { id: 'target-size', name: 'Compress to Target KB', description: 'Automatically tune quality to fit under your exact KB file-size limit.', category: 'optimize', accept: 'image/*', icon: 'Target' },
  { id: 'image-compress', name: 'Image Compressor', description: 'Compress single or batch JPG, PNG, and WebP images with size savings.', category: 'optimize', accept: 'image/*', multiple: true, icon: 'FileDown' },
  { id: 'svg-optimize', name: 'SVG Optimizer', description: 'Strip metadata, comments, and whitespace to minify SVG files cleanly.', category: 'optimize', accept: '.svg,image/svg+xml', icon: 'FileCode' },

  // Split & Frames
  { id: 'split-frames', name: 'Split GIF to Frames', description: 'Extract every frame of an animated GIF as PNG/JPG with ZIP download.', category: 'split', accept: '.gif,image/gif', icon: 'LayoutGrid' },
  { id: 'gif-to-sprite', name: 'GIF to Sprite Sheet', description: 'Pack all animated GIF frames into a single grid or strip PNG sprite sheet.', category: 'split', accept: '.gif,image/gif', icon: 'Table' },
  { id: 'sprite-cutter', name: 'Sprite Sheet Cutter', description: 'Slice a sprite sheet into individual frames (ZIP) or an animated GIF.', category: 'split', accept: 'image/*', icon: 'Grid2x2' },

  // Text & Overlay
  { id: 'add-text', name: 'Add Text to GIF / Image', description: 'Overlay custom text with font size, color, outline, and placement.', category: 'text-overlay', accept: 'image/*', icon: 'Type' },
  { id: 'white-caption', name: 'White Box Caption', description: 'Add a classic top white caption banner to any image or animated GIF.', category: 'text-overlay', accept: 'image/*', icon: 'MessageSquare' },

  // Converters
  { id: 'image-converter', name: 'Universal Image Converter', description: 'Batch convert between JPG, PNG, WebP, GIF, BMP, and AVIF.', category: 'converters', accept: 'image/*', multiple: true, icon: 'RefreshCw' },
  { id: 'animated-webp-apng', name: 'APNG & Animated WebP', description: 'Create Animated PNGs, convert APNG/WebP to GIF, or split frames to ZIP.', category: 'converters', accept: 'image/*', multiple: true, icon: 'Layers' },
  { id: 'heic-converter', name: 'HEIC / HEIF Converter', description: 'Convert Apple HEIC/HEIF photos into JPG, PNG, WebP, or GIF.', category: 'converters', accept: '.heic,.heif,image/heic,image/heif', multiple: true, icon: 'Smartphone' },
  { id: 'svg-converter', name: 'SVG Converter', description: 'Render SVG to crisp PNG/JPG/WebP or trace raster images to SVG.', category: 'converters', accept: '.svg,image/*', icon: 'PenTool' },
  { id: 'favicon-ico', name: 'Favicon & ICO Generator', description: 'Generate real .ico files plus Apple Touch and PWA icon bundles.', category: 'converters', accept: 'image/*', icon: 'Globe' },
  { id: 'gif-to-bitmap', name: 'GIF / Image to C Bitmap', description: 'Convert images or GIF frames into C/C++ PROGMEM arrays for Arduino/OLED.', category: 'converters', accept: 'image/*', icon: 'Cpu' },
  { id: 'image-to-datauri', name: 'Image to Data URI', description: 'Convert any image into Base64 Data URI, CSS, or HTML snippets.', category: 'converters', accept: 'image/*', icon: 'Code2' },

  // Video Tools
  { id: 'video-cut', name: 'Video Cutter', description: 'Trim start and end times of MP4, WebM, or MOV videos directly in browser.', category: 'video', accept: 'video/*', icon: 'Scissors' },
  { id: 'video-transform', name: 'Video Resize, Rotate & Filters', description: 'Resize, rotate, flip, watermark, or filter video and export WebM.', category: 'video', accept: 'video/*', icon: 'Sliders' },
  { id: 'video-speed-mute', name: 'Video Speed & Mute', description: 'Change video playback speed or remove audio completely (Mute).', category: 'video', accept: 'video/*', icon: 'VolumeX' },
  { id: 'video-to-frames', name: 'Video to JPG / PNG Sequence', description: 'Extract frames from a video at custom FPS into a downloadable ZIP.', category: 'video', accept: 'video/*', icon: 'Images' },
  { id: 'video-screenshot', name: 'Video Screenshot', description: 'Scrub to any timestamp and capture a full-resolution PNG or JPG frame.', category: 'video', accept: 'video/*', icon: 'Camera' },
  { id: 'images-to-video', name: 'Images to Video', description: 'Combine multiple images into a smooth slideshow WebM video.', category: 'video', accept: 'image/*', multiple: true, icon: 'PlaySquare' },

  // Audio Tools
  { id: 'audio-recorder', name: 'Voice & Audio Recorder', description: 'Record microphone audio with live waveform and export as MP3 or WAV.', category: 'audio', accept: '', icon: 'Mic', noFileRequired: true },
  { id: 'video-to-audio', name: 'Video to Audio (MP3 / WAV)', description: 'Extract the audio track from any video file into clean MP3 or WAV.', category: 'audio', accept: 'video/*', icon: 'Music' },
  { id: 'audio-cut-fade', name: 'Audio Cutter, Volume & Fade', description: 'Trim audio, adjust gain, and apply smooth fade-in / fade-out.', category: 'audio', accept: 'audio/*,video/*', icon: 'AudioLines' },
  { id: 'audio-merge', name: 'Merge Audio Files', description: 'Join multiple audio tracks sequentially into a single WAV file.', category: 'audio', accept: 'audio/*', multiple: true, icon: 'Layers' },
  { id: 'audio-speed-waveform', name: 'Audio Speed & Waveform Image', description: 'Change playback speed/pitch or render a minimalist PNG waveform.', category: 'audio', accept: 'audio/*', icon: 'Waves' },

  // Text Tools
  { id: 'image-ocr', name: 'Image to Text (OCR)', description: 'Extract copyable text from screenshots and photos 100% locally.', category: 'text-tools', accept: 'image/*', icon: 'ScanText', noFileRequired: true },
  { id: 'text-transform', name: 'Text Cleaner & Formatter', description: 'Word count, case, sort, dedupe, regex replace, CSV column, slug, Lorem Ipsum.', category: 'text-tools', accept: '', icon: 'AlignLeft', noFileRequired: true },
  { id: 'text-diff', name: 'Text Diff & Readability', description: 'Compare two texts line-by-line and inspect readability metrics.', category: 'text-tools', accept: '', icon: 'GitCompare', noFileRequired: true },
  { id: 'text-encode', name: 'Encode & Decode', description: 'Base64, URL encoding, and HTML entities encoder/decoder.', category: 'text-tools', accept: '', icon: 'Binary', noFileRequired: true },

  // Utilities
  { id: 'qr-generator', name: 'QR Code Generator', description: 'Create crisp PNG or SVG QR codes with custom colors and margins.', category: 'utilities', accept: '', icon: 'QrCode', noFileRequired: true },
  { id: 'qr-scanner', name: 'QR & Barcode Scanner', description: 'Decode QR codes and barcodes from uploaded images, clipboard, or webcam.', category: 'utilities', accept: 'image/*', icon: 'ScanLine', noFileRequired: true },
  { id: 'barcode-generator', name: 'Barcode Generator', description: 'Generate CODE128, EAN13, CODE39, and UPC barcodes as PNG or SVG.', category: 'utilities', accept: '', icon: 'Barcode', noFileRequired: true },
  { id: 'exif-tools', name: 'EXIF Viewer & Stripper', description: 'Inspect image metadata and strip EXIF from single or batch photos.', category: 'utilities', accept: 'image/*', multiple: true, icon: 'Info' },
  { id: 'compare-images', name: 'Compare Two Images', description: 'Interactive before/after split slider and pixel-level diff highlight.', category: 'utilities', accept: 'image/*', multiple: true, icon: 'SplitSquareHorizontal' },
  { id: 'color-picker', name: 'Color Picker, Palette & WCAG', description: 'Convert HEX/RGB/HSL, extract image palettes, and check WCAG contrast.', category: 'utilities', accept: 'image/*', icon: 'Palette', noFileRequired: true },
  { id: 'collage-passport', name: 'Collage & Passport Photo', description: 'Build clean multi-photo grids or standard passport-size print sheets.', category: 'utilities', accept: 'image/*', multiple: true, icon: 'LayoutTemplate' },
  { id: 'bulk-rename', name: 'Bulk File Renamer', description: 'Batch rename files with prefix, suffix, numbering, or regex -> ZIP.', category: 'utilities', accept: '*/*', multiple: true, icon: 'FolderEdit' }
];

export interface MediaOutput {
  blob?: Blob;
  filename?: string;
  originalSize?: number;
  previewUrl?: string;
  previewType?: 'image' | 'video' | 'audio' | 'text';
  previewText?: string;
  summary?: string;
  gallery?: { url: string; label: string }[];
}
