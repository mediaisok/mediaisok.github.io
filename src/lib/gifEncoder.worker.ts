import { GIFEncoder, quantize, applyPalette } from 'gifenc';

export interface GifWorkerFrame {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  delay: number;
}

export interface GifWorkerRequest {
  frames: GifWorkerFrame[];
  maxColors: number;
  repeat: number;
  useAlpha: boolean;
}

self.onmessage = (e: MessageEvent<GifWorkerRequest>) => {
  try {
    const { frames, maxColors, repeat, useAlpha } = e.data;
    const gif = GIFEncoder();

    for (let i = 0; i < frames.length; i++) {
      const { data, width, height, delay } = frames[i];
      const format = useAlpha ? 'rgba4444' : 'rgb565';
      const palette = quantize(data, maxColors, { format, oneBitAlpha: useAlpha });
      const index = applyPalette(data, palette, format);

      let transparentIndex: number | undefined;
      if (useAlpha) {
        transparentIndex = palette.findIndex((p) => p.length >= 4 && p[3] === 0);
        if (transparentIndex === -1) transparentIndex = undefined;
      }

      gif.writeFrame(index, width, height, {
        palette,
        delay: Math.max(20, Math.round(delay)),
        repeat: i === 0 ? repeat : undefined,
        transparent: transparentIndex !== undefined,
        transparentIndex,
        dispose: useAlpha ? 2 : 1
      });

      self.postMessage({ type: 'progress', pct: Math.round(((i + 1) / frames.length) * 95) });
    }

    gif.finish();
    const bytes = gif.bytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    (self as unknown as { postMessage: (msg: unknown, transfer?: Transferable[]) => void }).postMessage(
      { type: 'done', buffer: copy.buffer },
      [copy.buffer]
    );
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : 'GIF worker encoding failed.'
    });
  }
};
