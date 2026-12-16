// Type declarations for the vendored gifenc build (gifenc ships no types).
// The surface used by exporter/gif.ts is small; this mirrors it.
export interface GifFrameOptions {
  palette?: number[][];
  delay?: number;
  repeat?: number;
  first?: boolean;
  transparent?: boolean;
  transparentIndex?: number;
  dispose?: number;
}

export interface GifEncoderInstance {
  writeFrame(
    index: Uint8Array,
    width: number,
    height: number,
    opts?: GifFrameOptions
  ): void;
  finish(): void;
  bytes(): Uint8Array;
  bytesView(): Uint8Array;
  reset(): void;
}

export function GIFEncoder(opts?: {
  auto?: boolean;
  initialCapacity?: number;
}): GifEncoderInstance;
export function quantize(
  data: Uint8ClampedArray | Uint8Array,
  maxColors: number,
  opts?: { format?: string; oneBitAlpha?: boolean | number; clearAlpha?: boolean }
): number[][];
export function applyPalette(
  data: Uint8ClampedArray | Uint8Array,
  palette: number[][],
  format?: string
): Uint8Array;
