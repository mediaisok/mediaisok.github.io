declare module 'upng-js' {
  export interface DecodedPNG {
    width: number;
    height: number;
    depth: number;
    ctype: number;
    frames: {
      rect: { x: number; y: number; width: number; height: number };
      delay: number;
      dispose: number;
      blend: number;
    }[];
  }
  export function decode(buffer: ArrayBuffer): DecodedPNG;
  export function toRGBA8(img: DecodedPNG): ArrayBuffer[];
  export function encode(
    imgs: ArrayBuffer[],
    w: number,
    h: number,
    cnum: number,
    dels?: number[]
  ): ArrayBuffer;
}
