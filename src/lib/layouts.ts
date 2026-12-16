import type { LayoutsFileV2, LayoutId, ShapeId, SlotRect, LayoutEntry, CanvasDef, ZoneRect } from "@/types";

// layouts.v2.json is static build-time data.
import layoutsData from "@/data/layouts/layouts.v2.json";

const layouts = layoutsData as unknown as LayoutsFileV2;

export const LAYOUTS: LayoutsFileV2 = layouts;

// Layout metadata (cuts/cols/rows derived from the layout id pattern).
const LAYOUT_META: Record<LayoutId, { cuts: number; cols: number; rows: number; label: string }> = {
  "1x1": { cuts: 1, cols: 1, rows: 1, label: "1×1" },
  "2x1": { cuts: 2, cols: 1, rows: 2, label: "2×1" },
  "3x1": { cuts: 3, cols: 1, rows: 3, label: "3×1" },
  "4x1": { cuts: 4, cols: 1, rows: 4, label: "4×1" },
  "2x2": { cuts: 4, cols: 2, rows: 2, label: "2×2" },
  "2x3": { cuts: 6, cols: 2, rows: 3, label: "2×3" },
  "4x2": { cuts: 8, cols: 2, rows: 4, label: "4×2" },
};

export const LAYOUT_LIST: Array<{ id: LayoutId; cuts: number; cols: number; rows: number; label: string }> =
  (Object.keys(LAYOUT_META) as LayoutId[]).map((id) => ({ id, ...LAYOUT_META[id] }));

// v2 shapes: the ratio every cut keeps, whichever template is used.
// Landscape 4:3 is the photo-booth classic; portrait 3:4 and square 1:1 are
// generated with the same layout rules (see scripts/gen-layouts-v2.mjs).
export const SHAPES: Record<ShapeId, { id: ShapeId; label: string; ratio: [number, number] }> = {
  landscape: { id: "landscape", label: "Landscape", ratio: [4, 3] },
  portrait: { id: "portrait", label: "Portrait", ratio: [3, 4] },
  square: { id: "square", label: "Square", ratio: [1, 1] },
};

export const SHAPE_LIST: Array<{ id: ShapeId; label: string; ratio: [number, number] }> = Object.values(
  SHAPES
);

/** A shape's photo ratio as width / height (landscape 4/3, portrait 3/4, square 1). */
export function getShapeRatio(shapeId: ShapeId = "landscape"): number {
  const [w, h] = SHAPES[shapeId] ? SHAPES[shapeId].ratio : [4, 3];
  return w / h;
}

// The layout the booth's shot pills stand for: that many cuts in the default
// arrangement for the shape. A layout with the same cut count keeps its own
// arrangement (2x2 stays 2x2 when "4 shots" is picked).
export const DEFAULT_LAYOUT_FOR_CUTS: Record<number, LayoutId> = {
  1: "1x1",
  2: "2x1",
  3: "3x1",
  4: "4x1",
  6: "2x3",
  8: "4x2",
};

export function getCanvas(id: string): CanvasDef {
  const c = layouts.canvases[id];
  if (!c) throw new Error(`Unknown canvas: ${id}`);
  return c;
}

export function getLayoutEntry(layoutId: LayoutId, shapeId: ShapeId = "landscape"): LayoutEntry {
  const key = `${layoutId}:${shapeId}`;
  const entry = layouts.layouts[key];
  if (!entry) throw new Error(`No layout entry for ${key}`);
  return entry;
}

export function getSlots(layoutId: LayoutId, shapeId: ShapeId = "landscape"): SlotRect[] {
  return getLayoutEntry(layoutId, shapeId).slots;
}

export function getHeader(layoutId: LayoutId, shapeId: ShapeId = "landscape"): ZoneRect | null {
  return getLayoutEntry(layoutId, shapeId).header ?? null;
}

export function getFooter(layoutId: LayoutId, shapeId: ShapeId = "landscape"): ZoneRect | null {
  return getLayoutEntry(layoutId, shapeId).footer ?? null;
}

// For backward compat with code that referenced captionArea.
export function getCaptionArea(layoutId: LayoutId, shapeId: ShapeId = "landscape"): ZoneRect {
  return getFooter(layoutId, shapeId) ?? { x: 36, y: 1560, w: 528, h: 240 };
}

export function getCanvasForLayout(layoutId: LayoutId, shapeId: ShapeId = "landscape"): CanvasDef {
  const entry = getLayoutEntry(layoutId, shapeId);
  return getCanvas(entry.canvas);
}

export function getCutsForLayout(layoutId: LayoutId): number {
  return LAYOUT_META[layoutId].cuts;
}

/** Columns × rows of a layout's slot grid (the strips are drawn row-major). */
export function getGridForLayout(layoutId: LayoutId): { cols: number; rows: number } {
  const meta = LAYOUT_META[layoutId];
  return { cols: meta.cols, rows: meta.rows };
}

// Print sheet: two 2x6 strips on a 4x6 sheet.
export const PRINT_SHEET = {
  id: "strip-2up-4x6",
  paper: "4x6in",
  sheet: { w: 1200, h: 1800 },
  place: [
    { canvas: "strip-2x6", x: 0, y: 0 },
    { canvas: "strip-2x6", x: 600, y: 0 },
  ],
  cutLine: { x: 600 },
  note: "Two identical 2x6 strips per 4x6 sheet. Cut down the middle.",
};

export const SAFE_MARGIN_PX = 36;
export const BLEED_PX = 38;
