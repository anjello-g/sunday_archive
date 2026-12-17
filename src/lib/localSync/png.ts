// Sunday Archive — PNG helpers for sync.
// canvas.toBlob() writes no resolution chunk, so a PNG from the exporter has
// no DPI. addPngDpi() inserts a pHYs chunk right after IHDR. It is done once,
// when the file is made; after that the bytes are final and never touched.

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const IHDR_END = 8 + 4 + 4 + 13 + 4; // signature + length + type + data + crc

let table: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function isPng(b: Uint8Array): boolean {
  return b.length >= IHDR_END && SIGNATURE.every((v, i) => b[i] === v);
}

const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export interface ImageInfo {
  width: number;
  height: number;
  dpi?: number;
}

export function readPngInfo(b: Uint8Array): ImageInfo | null {
  if (!isPng(b)) return null;
  const info: ImageInfo = { width: u32(b, 16), height: u32(b, 20) };
  let o = 8;
  while (o + 12 <= b.length) {
    const len = u32(b, o);
    const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    if (type === "pHYs" && len === 9 && b[o + 16] === 1) {
      info.dpi = Math.round(u32(b, o + 8) * 0.0254);
      break;
    }
    if (type === "IDAT" || type === "IEND") break;
    o += 12 + len;
  }
  return info;
}

export function readGifInfo(b: Uint8Array): ImageInfo | null {
  const head = String.fromCharCode(...b.slice(0, 6));
  if (b.length < 10 || (head !== "GIF87a" && head !== "GIF89a")) return null;
  return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
}

/** Returns the same PNG with a pHYs chunk (unit: metre). Unchanged if it has one. */
export async function addPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  const src = new Uint8Array(await blob.arrayBuffer());
  const info = readPngInfo(src);
  if (!info || info.dpi !== undefined) return blob;

  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21); // length 4 + type 4 + data 9 + crc 4
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1; // unit = metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  const out = new Uint8Array(new ArrayBuffer(src.length + chunk.length));
  out.set(src.subarray(0, IHDR_END), 0);
  out.set(chunk, IHDR_END);
  out.set(src.subarray(IHDR_END), IHDR_END + chunk.length);
  return new Blob([out], { type: "image/png" });
}
