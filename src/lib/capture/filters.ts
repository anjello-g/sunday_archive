// Sunday Archive — booth looks. The chip filter is applied to the live video
// preview (CSS) and baked into the saved frame with the same pixel maths the
// renderer uses for photo grades, so the preview is what lands in the strip.

import type { BoothFilter } from "@/lib/storage/prefs";

export const FILTERS: Array<{ id: BoothFilter; label: string; css: string }> = [
  { id: "none", label: "None", css: "none" },
  { id: "warm", label: "Warm", css: "sepia(0.2) saturate(1.14) contrast(1.03) brightness(1.03)" },
  { id: "bw", label: "B&W", css: "grayscale(1) contrast(1.06)" },
  { id: "film", label: "Film", css: "sepia(0.34) contrast(1.08) saturate(0.82) brightness(0.98)" },
];

export function cssFilter(filter: BoothFilter): string {
  return FILTERS.find((f) => f.id === filter)?.css ?? "none";
}

/** Bake a booth filter into the pixels of a 2D canvas. */
export function bakeFilter(ctx: CanvasRenderingContext2D, filter: BoothFilter) {
  if (filter === "none") return;
  const { width, height } = ctx.canvas;
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, width, height).data;
  } catch {
    return;
  }
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (filter === "bw") {
      const v = 0.299 * r + 0.587 * g + 0.114 * b;
      data[i] = data[i + 1] = data[i + 2] = v;
    } else if (filter === "warm") {
      data[i] = Math.min(255, r * 1.08 + 12);
      data[i + 1] = Math.min(255, g * 1.02 + 4);
      data[i + 2] = Math.max(0, b * 0.9);
    } else if (filter === "film") {
      const v = 0.299 * r + 0.587 * g + 0.114 * b;
      data[i] = Math.min(255, v * 0.6 + r * 0.4 + 18);
      data[i + 1] = Math.min(255, v * 0.6 + g * 0.4 + 6);
      data[i + 2] = Math.min(255, v * 0.6 + b * 0.4 - 6);
    }
  }
  const image = new ImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
}
