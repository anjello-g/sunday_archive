// Sunday Archive — finger-friendly hit testing for the studio canvas.
//
// What this fixes compared with the old 12-unit padding:
//  - 12 canvas units are about 4 CSS px on a phone. Every target is now at
//    least MIN_TOUCH_CSS across, whatever its size on the strip.
//  - Frills are edge decorations (no x/y/width/height); the old code tested
//    a 100x100 box at the corner. They are tested on the band they draw.
//  - Order: the selected element first, then unlocked before locked, the
//    smaller before the larger, and photos last. A second tap on the same
//    spot selects the next thing underneath.

import { resolveElementBox, resolveTextBox } from "@/lib/rendering/draw";
import type { AnyElement, PhotoSlotElement, SlotRect } from "@/types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type HitKind = "sticker" | "text" | "image" | "frill" | "photo";

export interface HitTarget {
  id: string;
  box: Box; // canvas units
  rotation: number; // degrees
  locked: boolean;
  zIndex: number; // document order
  kind: HitKind;
}

/** Anything a finger lands on is at least this wide and tall, in CSS px. */
export const MIN_TOUCH_CSS = 44;

// The bands drawFrill() paints, in canvas units.
const SIDE_THICKNESS = 24;
const EDGE_THICKNESS = 32;

export type FrillEdge = "sides" | "top" | "bottom" | "frame";

/** The band a frill really occupies. Matches drawFrill() in draw.ts. */
export function frillBands(edge: FrillEdge, cw: number, ch: number): Box[] {
  if (edge === "top") return [{ x: 0, y: 0, w: cw, h: EDGE_THICKNESS }];
  if (edge === "bottom") return [{ x: 0, y: ch - EDGE_THICKNESS, w: cw, h: EDGE_THICKNESS }];
  if (edge === "sides") {
    return [
      { x: 0, y: 0, w: SIDE_THICKNESS, h: ch },
      { x: cw - SIDE_THICKNESS, y: 0, w: SIDE_THICKNESS, h: ch },
    ];
  }
  const h = Math.min(60, ch * 0.04);
  return [
    { x: 0, y: 0, w: cw, h },
    { x: 0, y: ch - h, w: cw, h },
  ];
}

/** One target per band of a frill. */
export function frillTargets(
  id: string,
  edge: FrillEdge,
  cw: number,
  ch: number,
  zIndex: number,
  locked: boolean
): HitTarget[] {
  return frillBands(edge, cw, ch).map((box) => ({
    id,
    box,
    rotation: 0,
    locked,
    zIndex,
    kind: "frill" as const,
  }));
}

/**
 * Everything on the strip a finger can select, in document order. Photo
 * slots come from the layout (positional: slot i is "photo-i+1"); a photo
 * override element, when there is one, lends the slot its id.
 */
export function buildHitTargets(
  elements: readonly AnyElement[],
  slots: readonly SlotRect[],
  cw: number,
  ch: number
): HitTarget[] {
  const out: HitTarget[] = [];
  elements.forEach((el, zIndex) => {
    if (el.visible === false || el.type === "background" || el.type === "photo-slot") return;
    if (el.type === "frill") {
      out.push(...frillTargets(el.id, el.edge ?? "sides", cw, ch, zIndex, el.locked === true));
      return;
    }
    // A template text line is outlined where the renderer placed it; an
    // anchored sticker where it hangs (or where it stepped aside to).
    const box = el.type === "text" ? resolveTextBox(el, cw, ch) : resolveElementBox(el, cw, ch);
    out.push({
      id: el.id,
      box,
      rotation: el.rotation ?? 0,
      locked: el.locked === true,
      zIndex,
      kind: el.type === "sticker" || el.type === "text" || el.type === "image" ? el.type : "sticker",
    });
  });
  slots.forEach((slot, i) => {
    const slotId = `photo-${i + 1}`;
    const override = elements.find((el) => el.type === "photo-slot" && (el as PhotoSlotElement).slotId === slotId);
    out.push({
      id: override?.id ?? slotId,
      box: slot,
      rotation: (override as PhotoSlotElement | undefined)?.rotation ?? 0,
      locked: override?.locked === true,
      zIndex: elements.length + i,
      kind: "photo",
    });
  });
  return out;
}

function inRotated(px: number, py: number, b: Box, rotDeg: number, padX: number, padY: number): boolean {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const r = (-rotDeg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx * cos - dy * sin + cx;
  const ly = dx * sin + dy * cos + cy;
  return lx >= b.x - padX && lx <= b.x + b.w + padX && ly >= b.y - padY && ly <= b.y + b.h + padY;
}

/**
 * The element under a point of the strip (canvas units).
 *
 * `displayScale` is CSS px per canvas unit; `selectedId` the element that is
 * selected now (it wins a new touch, so a selected thing can be picked up
 * again); `lastTapId` the element the previous tap on this spot selected, if
 * any — the tap then moves on to the next thing underneath.
 */
export function hitTest(
  px: number,
  py: number,
  targets: readonly HitTarget[],
  displayScale: number,
  selectedId: string | null,
  lastTapId: string | null = null
): string | null {
  const minUnits = MIN_TOUCH_CSS / Math.max(displayScale, 1e-6);
  const hits: Array<{ t: HitTarget; area: number }> = [];

  for (const t of targets) {
    const padX = Math.max(0, (minUnits - t.box.w) / 2);
    const padY = Math.max(0, (minUnits - t.box.h) / 2);
    if (inRotated(px, py, t.box, t.rotation, padX, padY)) {
      hits.push({ t, area: t.box.w * t.box.h });
    }
  }
  if (hits.length === 0) return null;

  // 1. The selected element wins, unless this is a repeated tap on the same
  //    spot (then the caller wants the thing underneath).
  const sel = hits.find((h) => h.t.id === selectedId && !h.t.locked);
  if (sel && lastTapId !== selectedId) return sel.t.id;

  // 2. Unlocked first, photos last, then the smaller area, then the one
  //    drawn on top.
  hits.sort((a, b) => {
    if (a.t.locked !== b.t.locked) return a.t.locked ? 1 : -1;
    const aPhoto = a.t.kind === "photo";
    const bPhoto = b.t.kind === "photo";
    if (aPhoto !== bPhoto) return aPhoto ? 1 : -1;
    if (a.area !== b.area) return a.area - b.area;
    return b.t.zIndex - a.t.zIndex;
  });

  // 3. A second tap on the same spot steps to the next thing underneath.
  if (lastTapId) {
    const ids = hits.map((h) => h.t.id);
    const i = ids.indexOf(lastTapId);
    if (i >= 0) {
      const nextId = ids[(i + 1) % ids.length];
      // Several bands of one frill share an id: step past all of them.
      if (nextId !== lastTapId) return nextId;
    }
  }
  return hits[0].t.id;
}
