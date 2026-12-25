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
  | 'circle-crop'
  | 'square-fit'
  | 'rotate'
  | 'cut-gif'
  | 'speed'
  | 'reverse'
  | 'loop-extend'
  | 'upscale'
  // Effects & Filters
  | 'effects'
  | 'blur-background'
  | 'photo-annotator'
  | 'censor'
  | 'round-reflection'
  | 'bg-remove'
  | 'overlay'
  | 'pixel-halftone'
  | 'static-to-gif'
  | 'shuffle-frames'
  | 'screenshot-beautifier'
  // Optimize & Compress
  | 'video-compress'
  | 'gif-optimize'
  | 'target-size'
  | 'image-compress'
  | 'svg-optimize'
  // Split & Frames
  | 'split-frames'
  | 'photo-splitter'
  | 'gif-to-sprite'
  | 'sprite-cutter'
  // Text & Overlay
  | 'meme-generator'
  | 'add-text'
  | 'white-caption'
  // Format Converters
  | 'image-converter'
  | 'audio-converter'
  | 'animated-webp-apng'
  | 'heic-converter'
  | 'svg-converter'
  | 'image-dpi'
  | 'favicon-ico'
  | 'gif-to-bitmap'
  | 'image-to-datauri'
  // Video Tools
  | 'video-cut'
  | 'video-crop'
  | 'video-merge'
  | 'video-transform'
  | 'video-speed-mute'
  | 'video-loop-reverse'
  | 'video-add-audio'
  | 'video-subtitles'
  | 'video-to-frames'
  | 'video-screenshot'
  | 'images-to-video'
  // Audio Tools
  | 'audio-recorder'
  | 'video-to-audio'
  | 'audio-cut-fade'
  | 'audio-eq-denoise'
  | 'audio-reverse-loop'
  | 'audio-to-video'
  | 'audio-merge'
  | 'audio-speed-waveform'
  | 'audio-transcribe'
  // Text Tools
  | 'image-ocr'
  | 'text-transform'
  | 'text-diff'
  | 'text-encode'
  // Utilities
  | 'webcam-booth'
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
  keywords?: string[];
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
  { id: 'gif-maker', name: 'GIF Maker', description: 'Combine multiple images into a smooth animated GIF with custom frame delays.', category: 'gif', accept: 'image/*', multiple: true, icon: 'Film', keywords: ['create gif', 'images to gif', 'animated gif maker'] },
  { id: 'gif-frame-editor', name: 'GIF Frame Editor', description: 'Reorder, delete, duplicate, and tune per-frame delays visually; export GIF or APNG.', category: 'gif', accept: 'image/*', multiple: true, icon: 'ListVideo', noFileRequired: true, keywords: ['edit gif frames', 'gif delay editor', 'apng maker'] },
  { id: 'video-to-gif', name: 'Video to GIF', description: 'Convert MP4, WebM, or MOV video clips into crisp animated GIFs.', category: 'gif', accept: 'video/*', icon: 'Clapperboard', keywords: ['mp4 to gif', 'mov to gif', 'video gif converter'] },
  { id: 'screen-recorder', name: 'Screen Recorder', description: 'Record your screen or window and export directly as WebM or GIF.', category: 'gif', accept: '', icon: 'Monitor', noFileRequired: true, keywords: ['online screen recorder', 'screen to gif'] },
  { id: 'gif-to-video', name: 'GIF to Video', description: 'Convert animated GIFs into lightweight WebM/MP4 video files.', category: 'gif', accept: '.gif,image/gif', icon: 'Video', keywords: ['gif to mp4', 'gif to webm'] },
  { id: 'gif-analyzer', name: 'GIF Analyzer', description: 'Inspect frame count, dimensions, duration, FPS, and per-frame timing.', category: 'gif', accept: '.gif,image/gif', icon: 'Activity', keywords: ['gif info', 'gif fps checker', 'gif inspector'] },
  { id: 'combine-gifs', name: 'Combine GIFs', description: 'Merge two or more animated GIFs side-by-side or stacked vertically.', category: 'gif', accept: '.gif,image/gif', multiple: true, icon: 'Columns2', keywords: ['merge gifs', 'side by side gif'] },

  // Transform
  { id: 'resize', name: 'Resize', description: 'Resize single or batch images and GIFs with exact dimensions or percentage.', category: 'transform', accept: 'image/*', multiple: true, icon: 'Maximize2', keywords: ['resize image online', 'batch image resizer', 'resize gif'] },
  { id: 'crop', name: 'Crop', description: 'Trim images or animated GIFs cleanly with an interactive crop box and aspect presets.', category: 'transform', accept: 'image/*', icon: 'Crop', keywords: ['crop image online', 'crop gif', 'aspect ratio crop'] },
  { id: 'circle-crop', name: 'Circle & Shape Cropper', description: 'Crop photos into transparent circles, squircles, hexagons, or stars with profile ring borders.', category: 'transform', accept: 'image/*', icon: 'Circle', noFileRequired: true, keywords: ['circle crop image', 'round profile picture maker', 'avatar cropper', 'pfp maker'] },
  { id: 'square-fit', name: 'Square Fit & No-Crop Border', description: 'Fit photos to 1:1, 4:5, 9:16, or 16:9 without cropping using blur, solid, or Polaroid borders.', category: 'transform', accept: 'image/*', multiple: true, icon: 'Frame', keywords: ['make image square without cropping', 'no crop instagram', 'add white border to photo', 'blur border'] },
  { id: 'rotate', name: 'Rotate & Flip', description: 'Rotate 90/180/270 degrees or flip horizontally/vertically (images & GIFs).', category: 'transform', accept: 'image/*', icon: 'RotateCw', keywords: ['rotate image', 'flip image horizontally', 'mirror photo'] },
  { id: 'cut-gif', name: 'Cut GIF Duration', description: 'Trim the start and end frame range of any animated GIF.', category: 'transform', accept: '.gif,image/gif', icon: 'Scissors', keywords: ['trim gif', 'cut gif length'] },
  { id: 'speed', name: 'Animation Speed', description: 'Speed up or slow down animated GIFs with a simple multiplier.', category: 'transform', accept: '.gif,image/gif', icon: 'Gauge', keywords: ['change gif speed', 'slow down gif', 'speed up gif'] },
  { id: 'reverse', name: 'Reverse & Boomerang', description: 'Reverse GIF frame order or create seamless ping-pong loops.', category: 'transform', accept: '.gif,image/gif', icon: 'Rewind', keywords: ['reverse gif', 'boomerang gif maker'] },
  { id: 'loop-extend', name: 'Loop & Extend GIF', description: 'Change GIF loop count or repeat cycles to extend playback duration.', category: 'transform', accept: '.gif,image/gif', icon: 'Repeat', keywords: ['loop gif', 'gif loop count'] },
  { id: 'upscale', name: 'Upscale & Enlarge', description: 'Enlarge images 2x to 4x with crisp smoothing or pixel-art scaling.', category: 'transform', accept: 'image/*', icon: 'ZoomIn', keywords: ['upscale image', 'enlarge photo', 'pixel art scaler'] },

  // Effects & Filters
  { id: 'effects', name: 'Effects & Filters', description: 'Apply grayscale, sepia, invert, brightness, contrast, blur, and vignette.', category: 'effects', accept: 'image/*', icon: 'SlidersHorizontal', keywords: ['photo filters online', 'grayscale image', 'invert colors'] },
  { id: 'blur-background', name: 'AI Blur Background & Color Splash', description: 'Keep subjects sharp while applying DSLR portrait bokeh blur or B&W color splash locally.', category: 'effects', accept: 'image/*', icon: 'Sparkle', keywords: ['blur background online', 'portrait mode blur', 'color splash photo', 'bokeh effect'] },
  { id: 'photo-annotator', name: 'Photo Annotator & Markup', description: 'Draw arrows, boxes, circles, highlighter, freehand pen, and numbered steps on images.', category: 'effects', accept: 'image/*', icon: 'Highlighter', noFileRequired: true, keywords: ['annotate image online', 'draw on image', 'add arrow to screenshot', 'image markup'] },
  { id: 'censor', name: 'Censor (Blur / Pixelate)', description: 'Click and drag to pixelate, blur, or black out areas on images or GIFs.', category: 'effects', accept: 'image/*', icon: 'EyeOff', keywords: ['blur face in photo', 'pixelate image', 'redact screenshot'] },
  { id: 'round-reflection', name: 'Round Corners & Reflection', description: 'Add smooth rounded corners or a clean bottom reflection.', category: 'effects', accept: 'image/*', icon: 'Square', keywords: ['round image corners', 'rounded png'] },
  { id: 'bg-remove', name: 'Background Remover', description: 'Remove backgrounds using fast solid-color tolerance or local AI model.', category: 'effects', accept: 'image/*', icon: 'Eraser', keywords: ['remove background from image', 'ai background remover', 'transparent png maker'] },
  { id: 'overlay', name: 'Add Overlay / Watermark', description: 'Stamp a logo or watermark onto single or batch photos and animated GIFs.', category: 'effects', accept: 'image/*', multiple: true, icon: 'Stamp', keywords: ['watermark image online', 'batch watermark', 'add logo to photo'] },
  { id: 'pixel-halftone', name: 'Pixel Art & Halftone', description: 'Transform photos or GIFs into retro pixel art or dot-screen halftone.', category: 'effects', accept: 'image/*', icon: 'Grid3x3', keywords: ['photo to pixel art', 'halftone effect online'] },
  { id: 'static-to-gif', name: 'Static Image to GIF', description: 'Animate any still photo with zoom, pulse, pan, spin, or glitch motion.', category: 'effects', accept: 'image/*', icon: 'Sparkles', keywords: ['animate photo to gif', 'ken burns gif'] },
  { id: 'shuffle-frames', name: 'Shuffle GIF Frames', description: 'Randomize the frame playback order of an animated GIF.', category: 'effects', accept: '.gif,image/gif', icon: 'Shuffle', keywords: ['randomize gif frames'] },
  { id: 'screenshot-beautifier', name: 'Screenshot Beautifier', description: 'Frame screenshots with gradients, shadows, window chrome, and aspect presets.', category: 'effects', accept: 'image/*', icon: 'MonitorSmartphone', noFileRequired: true, keywords: ['screenshot mockup', 'beautify screenshot', 'browser frame'] },

  // Optimize & Compress
  { id: 'video-compress', name: 'Video Compressor', description: 'Shrink MP4/WebM video file size with Discord 10MB, WhatsApp 16MB, Email 25MB, or custom MB presets.', category: 'optimize', accept: 'video/*', icon: 'FileVideo', keywords: ['compress video online', 'video compressor for discord', 'reduce mp4 size', 'shrink video'] },
  { id: 'gif-optimize', name: 'GIF Optimizer', description: 'Shrink GIF file size via palette reduction, frame dropping, and scaling.', category: 'optimize', accept: '.gif,image/gif', icon: 'Minimize2', keywords: ['compress gif', 'reduce gif file size'] },
  { id: 'target-size', name: 'Compress to Target KB', description: 'Automatically tune quality to fit under your exact KB file-size limit.', category: 'optimize', accept: 'image/*', icon: 'Target', keywords: ['compress image to 100kb', 'compress jpg to 50kb', 'exact kb compressor'] },
  { id: 'image-compress', name: 'Image Compressor', description: 'Compress single or batch JPG, PNG, and WebP images with size savings.', category: 'optimize', accept: 'image/*', multiple: true, icon: 'FileDown', keywords: ['compress image online', 'tinypng alternative', 'reduce photo size'] },
  { id: 'svg-optimize', name: 'SVG Optimizer', description: 'Strip metadata, comments, and whitespace to minify SVG files cleanly.', category: 'optimize', accept: '.svg,image/svg+xml', icon: 'FileCode', keywords: ['minify svg', 'compress svg online'] },

  // Split & Frames
  { id: 'split-frames', name: 'Split GIF to Frames', description: 'Extract every frame of an animated GIF as PNG/JPG with ZIP download.', category: 'split', accept: '.gif,image/gif', icon: 'LayoutGrid', keywords: ['extract gif frames', 'gif to png sequence'] },
  { id: 'photo-splitter', name: 'Photo Grid & Instagram Splitter', description: 'Slice photos into 3x3 Instagram grids, 3x1 carousels, halves, or custom rows and columns.', category: 'split', accept: 'image/*', icon: 'LayoutDashboard', keywords: ['split image online', 'instagram grid splitter', '3x3 photo splitter', 'split photo in half'] },
  { id: 'gif-to-sprite', name: 'GIF to Sprite Sheet', description: 'Pack all animated GIF frames into a single grid or strip PNG sprite sheet.', category: 'split', accept: '.gif,image/gif', icon: 'Table', keywords: ['gif to spritesheet', 'animation sprite sheet'] },
  { id: 'sprite-cutter', name: 'Sprite Sheet Cutter', description: 'Slice a sprite sheet into individual frames (ZIP) or an animated GIF.', category: 'split', accept: 'image/*', icon: 'Grid2x2', keywords: ['slice sprite sheet', 'sprite sheet to gif'] },

  // Text & Overlay
  { id: 'meme-generator', name: 'Meme Generator', description: 'Create classic top/bottom Impact memes or modern caption memes on images and GIFs.', category: 'text-overlay', accept: 'image/*', icon: 'Smile', noFileRequired: true, keywords: ['meme generator', 'meme maker online', 'top bottom text meme', 'gif meme maker'] },
  { id: 'add-text', name: 'Add Text to GIF / Image', description: 'Overlay custom text with font size, color, outline, and placement.', category: 'text-overlay', accept: 'image/*', icon: 'Type', keywords: ['add text to photo', 'add text to gif'] },
  { id: 'white-caption', name: 'White Box Caption', description: 'Add a classic top white caption banner to any image or animated GIF.', category: 'text-overlay', accept: 'image/*', icon: 'MessageSquare', keywords: ['white caption bar', 'add caption above gif'] },

  // Converters
  { id: 'image-converter', name: 'Universal Image Converter', description: 'Batch convert between JPG, PNG, WebP, GIF, BMP, and AVIF.', category: 'converters', accept: 'image/*', multiple: true, icon: 'RefreshCw', keywords: ['webp to png', 'webp to jpg', 'png to jpg', 'image format converter'] },
  { id: 'audio-converter', name: 'Batch Audio Converter', description: 'Convert WAV, M4A, FLAC, OGG, or WebM audio files to MP3 (128-320kbps) or WAV in batch.', category: 'converters', accept: 'audio/*,video/*', multiple: true, icon: 'FileAudio', keywords: ['wav to mp3', 'm4a to mp3', 'flac to mp3', 'ogg to mp3', 'audio converter online'] },
  { id: 'animated-webp-apng', name: 'APNG & Animated WebP', description: 'Create Animated PNGs, convert APNG/WebP to GIF, or split frames to ZIP.', category: 'converters', accept: 'image/*', multiple: true, icon: 'Layers', keywords: ['webp to gif', 'apng to gif', 'gif to apng', 'animated webp splitter'] },
  { id: 'heic-converter', name: 'HEIC / HEIF Converter', description: 'Convert Apple HEIC/HEIF photos into JPG, PNG, WebP, or GIF.', category: 'converters', accept: '.heic,.heif,image/heic,image/heif', multiple: true, icon: 'Smartphone', keywords: ['heic to jpg', 'heic to png', 'iphone photo converter'] },
  { id: 'svg-converter', name: 'SVG Converter', description: 'Render SVG to crisp PNG/JPG/WebP or trace raster images to SVG.', category: 'converters', accept: '.svg,image/*', icon: 'PenTool', keywords: ['svg to png', 'png to svg', 'svg converter'] },
  { id: 'image-dpi', name: 'Image DPI Converter', description: 'Change PNG or JPEG DPI metadata (72 / 150 / 300 / 600 DPI) with print size calculator.', category: 'converters', accept: 'image/png,image/jpeg,.png,.jpg,.jpeg', multiple: true, icon: 'Printer', keywords: ['change image dpi online', 'convert image to 300 dpi', 'dpi changer'] },
  { id: 'favicon-ico', name: 'Favicon & ICO Generator', description: 'Generate real .ico files plus Apple Touch and PWA icon bundles.', category: 'converters', accept: 'image/*', icon: 'Globe', keywords: ['png to ico', 'favicon generator'] },
  { id: 'gif-to-bitmap', name: 'GIF / Image to C Bitmap', description: 'Convert images or GIF frames into C/C++ PROGMEM arrays for Arduino/OLED.', category: 'converters', accept: 'image/*', icon: 'Cpu', keywords: ['image to c array', 'oled bitmap converter'] },
  { id: 'image-to-datauri', name: 'Image to Data URI', description: 'Convert any image into Base64 Data URI, CSS, or HTML snippets.', category: 'converters', accept: 'image/*', icon: 'Code2', keywords: ['image to base64', 'png to data uri'] },

  // Video Tools
  { id: 'video-cut', name: 'Video Cutter', description: 'Trim start and end times of MP4, WebM, or MOV videos directly in browser.', category: 'video', accept: 'video/*', icon: 'Scissors', keywords: ['trim video online', 'cut mp4 online'] },
  { id: 'video-crop', name: 'Video Cropper', description: 'Crop video frames visually with 9:16 TikTok/Reels, 1:1, 16:9, or custom aspect ratios.', category: 'video', accept: 'video/*', icon: 'Crop', keywords: ['crop video online', 'crop mp4', 'video to 9:16'] },
  { id: 'video-merge', name: 'Merge Videos', description: 'Combine and stitch multiple MP4, WebM, or MOV clips sequentially into one video.', category: 'video', accept: 'video/*', multiple: true, icon: 'Combine', keywords: ['merge videos online', 'combine mp4 clips', 'video joiner'] },
  { id: 'video-transform', name: 'Video Resize, Rotate & Filters', description: 'Resize, rotate, flip, or filter video and export as MP4 or WebM.', category: 'video', accept: 'video/*', icon: 'Sliders', keywords: ['resize video online', 'rotate video', 'flip video'] },
  { id: 'video-speed-mute', name: 'Video Speed & Mute', description: 'Change video playback speed or remove audio completely (Mute).', category: 'video', accept: 'video/*', icon: 'VolumeX', keywords: ['mute video online', 'remove audio from video', 'change video speed'] },
  { id: 'video-loop-reverse', name: 'Video Loop & Reverse', description: 'Loop video clips 2x to 10x or play videos backward in reverse.', category: 'video', accept: 'video/*', icon: 'Repeat2', keywords: ['loop video online', 'reverse video online', 'play video backwards'] },
  { id: 'video-add-audio', name: 'Add Music / Replace Video Audio', description: 'Mix a background MP3/WAV track into a video or replace its original audio.', category: 'video', accept: 'video/*', icon: 'Music2', keywords: ['add music to video online', 'replace audio in video', 'add audio to mp4'] },
  { id: 'video-subtitles', name: 'Subtitles Editor & Burner', description: 'Edit SRT/VTT files, convert formats, shift sync timing, or burn captions onto video.', category: 'video', accept: 'video/*,.srt,.vtt', icon: 'Captions', noFileRequired: true, keywords: ['add subtitles to video online', 'srt to vtt', 'shift srt timing', 'burn subtitles to mp4'] },
  { id: 'video-to-frames', name: 'Video to JPG / PNG Sequence', description: 'Extract frames from a video at custom FPS into a downloadable ZIP.', category: 'video', accept: 'video/*', icon: 'Images', keywords: ['video to frames', 'extract images from video'] },
  { id: 'video-screenshot', name: 'Video Screenshot', description: 'Scrub to any timestamp and capture a full-resolution PNG or JPG frame.', category: 'video', accept: 'video/*', icon: 'Camera', keywords: ['screenshot from video', 'capture frame from mp4'] },
  { id: 'images-to-video', name: 'Images to Video', description: 'Combine multiple images into a smooth slideshow WebM video.', category: 'video', accept: 'image/*', multiple: true, icon: 'PlaySquare', keywords: ['photos to video', 'slideshow maker'] },

  // Audio Tools
  { id: 'audio-recorder', name: 'Voice & Audio Recorder', description: 'Record microphone audio with live waveform and export as MP3 or WAV.', category: 'audio', accept: '', icon: 'Mic', noFileRequired: true, keywords: ['online voice recorder', 'record mic to mp3'] },
  { id: 'video-to-audio', name: 'Video to Audio (MP3 / WAV)', description: 'Extract the audio track from any video file into clean MP3 or WAV.', category: 'audio', accept: 'video/*', icon: 'Music', keywords: ['mp4 to mp3', 'extract audio from video'] },
  { id: 'audio-cut-fade', name: 'Audio Cutter, Volume & Fade', description: 'Trim audio, adjust gain, and apply smooth fade-in / fade-out.', category: 'audio', accept: 'audio/*,video/*', icon: 'AudioLines', keywords: ['mp3 cutter online', 'trim audio', 'volume booster'] },
  { id: 'audio-eq-denoise', name: 'Audio Equalizer & Bass Booster', description: 'Shape audio with a 5-band EQ, Bass Boost, Vocal Clarity, Podcast presets, and noise rumble filter.', category: 'audio', accept: 'audio/*,video/*', icon: 'SlidersVertical', keywords: ['bass booster online', 'online audio equalizer', 'clean background noise audio', 'vocal clarity'] },
  { id: 'audio-reverse-loop', name: 'Reverse Audio & Looper', description: 'Play audio backwards, loop tracks seamlessly with crossfade, or make 30s ringtones.', category: 'audio', accept: 'audio/*,video/*', icon: 'RotateCcw', keywords: ['reverse audio online', 'loop mp3 online', 'ringtone maker'] },
  { id: 'audio-to-video', name: 'Audio to Video (Audiogram)', description: 'Turn an MP3/WAV and cover photo into a video with an animated waveform visualizer.', category: 'audio', accept: 'audio/*', icon: 'Tv', keywords: ['mp3 to mp4 converter', 'audio to video with image', 'audiogram maker', 'music visualizer'] },
  { id: 'audio-merge', name: 'Merge Audio Files', description: 'Join multiple audio tracks sequentially into a single MP3 or WAV file.', category: 'audio', accept: 'audio/*', multiple: true, icon: 'Layers', keywords: ['merge mp3 online', 'combine audio files'] },
  { id: 'audio-speed-waveform', name: 'Audio Speed & Waveform Image', description: 'Change playback speed/pitch or render a minimalist PNG waveform.', category: 'audio', accept: 'audio/*', icon: 'Waves', keywords: ['change audio speed', 'audio waveform generator'] },
  { id: 'audio-transcribe', name: 'Audio / Video to Text (Whisper AI)', description: 'Transcribe spoken audio or video locally into plain text or SRT subtitles with Whisper AI.', category: 'audio', accept: 'audio/*,video/*', icon: 'FileText', noFileRequired: true, keywords: ['audio to text converter', 'transcribe audio free', 'video to text', 'speech to srt'] },

  // Text Tools
  { id: 'image-ocr', name: 'Image to Text (OCR)', description: 'Extract copyable text from screenshots and photos 100% locally.', category: 'text-tools', accept: 'image/*', icon: 'ScanText', noFileRequired: true, keywords: ['image to text', 'online ocr', 'extract text from screenshot'] },
  { id: 'text-transform', name: 'Text Cleaner & Formatter', description: 'Word count, case, sort, dedupe, regex replace, CSV column, slug, Lorem Ipsum.', category: 'text-tools', accept: '', icon: 'AlignLeft', noFileRequired: true, keywords: ['word counter', 'case converter', 'remove duplicate lines'] },
  { id: 'text-diff', name: 'Text Diff & Readability', description: 'Compare two texts line-by-line and inspect readability metrics.', category: 'text-tools', accept: '', icon: 'GitCompare', noFileRequired: true, keywords: ['text diff checker', 'compare two texts'] },
  { id: 'text-encode', name: 'Encode & Decode', description: 'Base64, URL encoding, and HTML entities encoder/decoder.', category: 'text-tools', accept: '', icon: 'Binary', noFileRequired: true, keywords: ['base64 encode decode', 'url encoder'] },

  // Utilities
  { id: 'webcam-booth', name: 'Webcam Photo & Video Booth', description: 'Test your webcam, apply live filters with a countdown timer, and capture PNGs or WebM videos.', category: 'utilities', accept: '', icon: 'Aperture', noFileRequired: true, keywords: ['online webcam test', 'take photo online', 'webcam recorder'] },
  { id: 'qr-generator', name: 'QR Code Generator', description: 'Create crisp PNG or SVG QR codes with custom colors and margins.', category: 'utilities', accept: '', icon: 'QrCode', noFileRequired: true, keywords: ['qr code generator free', 'svg qr code'] },
  { id: 'qr-scanner', name: 'QR & Barcode Scanner', description: 'Decode QR codes and barcodes from uploaded images, clipboard, or webcam.', category: 'utilities', accept: 'image/*', icon: 'ScanLine', noFileRequired: true, keywords: ['scan qr code from image', 'online barcode scanner'] },
  { id: 'barcode-generator', name: 'Barcode Generator', description: 'Generate CODE128, EAN13, CODE39, and UPC barcodes as PNG or SVG.', category: 'utilities', accept: '', icon: 'Barcode', noFileRequired: true, keywords: ['barcode generator online', 'ean13 generator'] },
  { id: 'exif-tools', name: 'EXIF Viewer & Stripper', description: 'Inspect image metadata and strip EXIF from single or batch photos.', category: 'utilities', accept: 'image/*', multiple: true, icon: 'Info', keywords: ['remove exif data', 'exif viewer online', 'strip photo metadata'] },
  { id: 'compare-images', name: 'Compare Two Images', description: 'Interactive before/after split slider and pixel-level diff highlight.', category: 'utilities', accept: 'image/*', multiple: true, icon: 'SplitSquareHorizontal', keywords: ['compare two images online', 'image diff checker'] },
  { id: 'color-picker', name: 'Color Picker, Palette & WCAG', description: 'Convert HEX/RGB/HSL, extract image palettes, and check WCAG contrast.', category: 'utilities', accept: 'image/*', icon: 'Palette', noFileRequired: true, keywords: ['color picker from image', 'palette extractor', 'wcag contrast checker'] },
  { id: 'collage-passport', name: 'Collage & Passport Photo', description: 'Build clean multi-photo grids or standard passport-size print sheets.', category: 'utilities', accept: 'image/*', multiple: true, icon: 'LayoutTemplate', keywords: ['photo collage maker', 'passport photo sheet maker'] },
  { id: 'bulk-rename', name: 'Bulk File Renamer', description: 'Batch rename files with prefix, suffix, numbering, or regex -> ZIP.', category: 'utilities', accept: '*/*', multiple: true, icon: 'FolderEdit', keywords: ['bulk rename files online', 'batch file renamer'] }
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
