// Sunday Archive — GIF of the shots (plan: "GIF from the shots").
// Encodes the placed photos as an animated GIF: one frame per shot, cover-fit
// into a frame in the shape's ratio (4:3 by default), looping forever. Small
// enough to share. The encoder is the MIT-licensed gifenc build vendored next
// to this file, so the project builds with no extra dependency to install.

import { GIFEncoder, quantize, applyPalette } from "./vendor/gifenc.js";
import type { PhotoSource } from "@/lib/rendering/renderer";

export interface ShotGifOptions {
  /** Frame width in px (height follows the ratio). Default 480x360. */
  width?: number;
  /** Time a frame stays on screen, ms. */
  delayMs?: number;
  /** Cut ratio width/height of the shots' shape — 4/3, 3/4 or 1. Default 4/3. */
  ratio?: number;
}

const GIF_WIDTH = 480;
const GIF_HEIGHT = 360;

export async function renderShotGif(
  photos: PhotoSource[],
  opts: ShotGifOptions = {}
): Promise<Blob> {
  const w = opts.width ?? GIF_WIDTH;
  const h = Math.round(w / (opts.ratio ?? 4 / 3));
  const delay = opts.delayMs ?? 600;
  const frames = photos.filter((p) => p.img && p.img.naturalWidth > 0);
  if (frames.length === 0) throw new Error("No shots to encode");

  const gif = GIFEncoder();
  for (const photo of frames) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No 2D context");
    // Cover-fit the shot into the frame, centred — the same crop the slots use.
    const scale = Math.max(w / photo.width, h / photo.height);
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.drawImage(photo.img!, (w - dw) / 2, (h - dh) / 2, dw, dh);
    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, w, h, { palette, delay });
    canvas.width = 0;
    canvas.height = 0;
  }
  gif.finish();
  // Copy into a fresh ArrayBuffer so Blob sees an ArrayBuffer, not a
  // possibly-SharedArrayBuffer-backed Uint8Array (TS lib mismatch).
  const bytes = gif.bytes();
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return new Blob([buf], { type: "image/gif" });
}
