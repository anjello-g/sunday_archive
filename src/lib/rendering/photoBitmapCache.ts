// Sunday Archive — photo looks, applied once per photo, look and size.
//
// Before, applyPhotoFilter() allocated a canvas and walked getImageData over
// every pixel of every graded slot on EVERY render. The strip re-renders for
// many reasons (undo, a property change, a layout change), so the same photo
// was graded again and again — the second largest cost in the studio.
//
// Now the graded bitmap is kept and drawn with a plain drawImage. The key is
// the exact rounded draw size (in layout units, the same at preview and export
// scale), so the cached pixels are the pixels the old code produced each time:
// the strip stays pixel-identical, which the golden tests check.

export type Look = "warm" | "film" | "bw" | "soft" | "cool";

/** What can be graded: a decoded photo or its editor-sized preview. */
export type PhotoImage = HTMLImageElement | ImageBitmap;

export type Grade = (px: Uint8ClampedArray, look: Look) => void;

// Memory stays flat: entries are evicted least-recently-used first once the
// bitmaps together pass the budget. One entry larger than the per-entry cap
// (a photo zoomed far in) is graded once and not kept.
const MAX_TOTAL_PIXELS = 12_000_000;
const MAX_ENTRY_PIXELS = 3_000_000;
const MAX_PER_PHOTO = 8;

interface Entry {
  map: Map<string, HTMLCanvasElement>; // the owner photo's own entries
  token: object; // unregister token for the finalizer
  key: string;
  pixels: number;
  used: number;
}

const perPhoto = new WeakMap<object, Map<string, HTMLCanvasElement>>();
let lru: Entry[] = [];
let totalPixels = 0;
let tick = 0;

// When a photo is garbage-collected, its graded bitmaps go with it.
const registry =
  typeof FinalizationRegistry !== "undefined"
    ? new FinalizationRegistry<Entry>((entry) => {
        lru = lru.filter((e) => e !== entry);
        totalPixels -= entry.pixels;
      })
    : null;

/** The old pixel loop, unchanged. */
export function gradePixels(px: Uint8ClampedArray, filter: Look): void {
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i],
      g = px[i + 1],
      b = px[i + 2];
    if (filter === "bw") {
      const v = 0.299 * r + 0.587 * g + 0.114 * b;
      px[i] = px[i + 1] = px[i + 2] = v;
    } else if (filter === "warm") {
      px[i] = Math.min(255, r * 1.08 + 12);
      px[i + 1] = Math.min(255, g * 1.02 + 4);
      px[i + 2] = Math.max(0, b * 0.9);
    } else if (filter === "film") {
      const v = 0.299 * r + 0.587 * g + 0.114 * b;
      px[i] = Math.min(255, v * 0.6 + r * 0.4 + 18);
      px[i + 1] = Math.min(255, v * 0.6 + g * 0.4 + 6);
      px[i + 2] = Math.min(255, v * 0.6 + b * 0.4 - 6);
    } else if (filter === "cool") {
      px[i] = Math.max(0, r * 0.94);
      px[i + 1] = Math.min(255, g * 1.0 + 2);
      px[i + 2] = Math.min(255, b * 1.1 + 8);
    } else if (filter === "soft") {
      px[i] = r * 0.92 + 235 * 0.08;
      px[i + 1] = g * 0.92 + 230 * 0.08;
      px[i + 2] = b * 0.92 + 225 * 0.08;
    }
  }
}

function renderGraded(src: PhotoImage, look: Look, w: number, h: number, grade: Grade): HTMLCanvasElement | null {
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d");
  if (!octx) return null;
  octx.drawImage(src, 0, 0, w, h);
  try {
    const data = octx.getImageData(0, 0, w, h);
    grade(data.data, look);
    octx.putImageData(data, 0, 0);
    return off;
  } catch {
    // SecurityError on a cross-origin photo: the caller draws it ungraded.
    return null;
  }
}

function evict(entry: Entry) {
  entry.map.delete(entry.key);
  lru = lru.filter((e) => e !== entry);
  totalPixels -= entry.pixels;
  registry?.unregister(entry.token);
}

/**
 * The photo with its look applied, sized `w` x `h` (already rounded). Returns
 * null when the photo could not be read; the caller then draws it plainly.
 */
export function getLookedBitmap(
  src: PhotoImage,
  look: Look,
  w: number,
  h: number,
  grade: Grade = gradePixels
): HTMLCanvasElement | null {
  const key = `${look}:${w}x${h}`;
  const pixels = w * h;
  let own = perPhoto.get(src);
  if (own) {
    const hit = own.get(key);
    if (hit) {
      const entry = lru.find((e) => e.map === own && e.key === key);
      if (entry) entry.used = ++tick;
      return hit;
    }
  }
  const canvas = renderGraded(src, look, w, h, grade);
  if (!canvas) return null;
  if (pixels > MAX_ENTRY_PIXELS) return canvas;

  if (!own) perPhoto.set(src, (own = new Map()));
  own.set(key, canvas);
  const token = {};
  const entry: Entry = { map: own, token, key, pixels, used: ++tick };
  lru.push(entry);
  totalPixels += pixels;
  registry?.register(src, entry, token);

  // Per photo: drop the least recently used once there are too many.
  let count = 0;
  for (const e of lru) if (e.map === own) count += 1;
  if (count > MAX_PER_PHOTO) {
    let oldest: Entry | null = null;
    for (const e of lru) {
      if (e.map === own && e !== entry && (!oldest || e.used < oldest.used)) oldest = e;
    }
    if (oldest) evict(oldest);
  }
  // Overall: drop least recently used entries until back under the budget.
  while (totalPixels > MAX_TOTAL_PIXELS) {
    let oldest: Entry | null = null;
    for (const e of lru) {
      if (e !== entry && (!oldest || e.used < oldest.used)) oldest = e;
    }
    if (!oldest) break;
    evict(oldest);
  }
  return canvas;
}

/** Drop everything (leaving the studio, a memory check). */
export function clearLookCache(): void {
  for (const entry of lru) {
    entry.map.delete(entry.key);
    registry?.unregister(entry.token);
  }
  lru = [];
  totalPixels = 0;
}

/** Pixel area of the cached bitmaps right now (for the debug counter). */
export function lookCachePixels(): number {
  return totalPixels;
}

/** Width and height of a photo or its preview, whichever type it is. */
export function photoSize(img: PhotoImage): { w: number; h: number } {
  if ("naturalWidth" in img) return { w: img.naturalWidth, h: img.naturalHeight };
  return { w: img.width, h: img.height };
}
