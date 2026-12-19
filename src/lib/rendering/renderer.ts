// Sunday Archive — single Canvas 2D renderer (facade).
// Preview and export both call renderStrip. One renderer is the rule that
// keeps preview visually identical to export (Phase 2, Phase 6). The drawing
// helpers live in ./draw, the text/sticker planner in ./layout, the font and
// image loading in ./assets and the shared options in ./types.

import { getSlots, getCanvasForLayout } from "@/lib/layouts";
import type {
  AnyElement,
  PhotoSlotElement,
  StickerElement,
  FrillElement,
  TextElement,
  ImageElement,
  PhotoGrade,
  Family,
  TemplateFile,
} from "@/types";
import { familyOf, photoGradeOf } from "@/lib/templates";
import { applyFooterText, footerSettingsFromPrefs } from "@/lib/templates/footerText";
import type { PhotoSource, RenderOptions } from "./types";
import {
  drawBackground,
  drawPhotoSlot,
  drawSticker,
  drawFrill,
  drawText,
  drawImage,
  drawPaperGrain,
  drawStripCorners,
  drawSafeMarginGuide,
  noteDrawnText,
} from "./draw";
import { planTextLayout, planStickers } from "./layout";
import { loadAssetImage, awaitImage } from "./assets";

// The default photo grade comes from the template's family (brief: "Add a
// default photoGrade per family"). A slot with its own filter keeps it.
const GRADE_FILTER: Record<PhotoGrade, "none" | "warm" | "film" | "bw" | "soft" | "cool"> = {
  soft: "soft",
  "warm-film": "film",
  clean: "none",
  cool: "cool",
};

// Strip corner radius follows the family (brief family table), not the UI radii.
const FAMILY_RADIUS: Record<Family, number> = {
  sky: 14,
  soft: 28,
  film: 0,
  gallery: 6,
  fresh: 20,
  scrapbook: 6,
  holiday: 12,
};

/**
 * The element set a render will draw: the template merged with the person's
 * edits (the same merge renderStrip does) with the strip-text setting applied
 * to the lines they have not edited. Callers that load fonts before drawing
 * pass this to awaitFonts, so the caption's own characters (Hangul, emoji)
 * load in the face that will draw them.
 */
export function resolveStripElements(
  template: TemplateFile,
  elementsOverride?: AnyElement[]
): AnyElement[] {
  const overrides = elementsOverride ?? [];
  const merged: AnyElement[] = [];
  const seen = new Set<string>();
  for (const el of template.elements) {
    const ov = overrides.find((o) => o.id === el.id);
    if (ov) {
      merged.push(ov);
      seen.add(ov.id);
    } else {
      merged.push(el);
    }
  }
  for (const ov of overrides) {
    if (!seen.has(ov.id)) merged.push(ov);
  }
  return applyFooterText(
    merged,
    template,
    footerSettingsFromPrefs(),
    new Set(overrides.map((o) => o.id))
  );
}

// The single renderer entry point. Both the studio preview and the export
// pipeline call this with the same options. Returns nothing.
export function renderStrip(
  ctx: CanvasRenderingContext2D,
  options: RenderOptions
): void {
  const { template, layoutId, shapeId, photos, elementsOverride, drawBackground: drawBg = true, drawSafeMargin: drawGuide = false } = options;
  const canvasDef = getCanvasForLayout(layoutId, shapeId);
  const slots = getSlots(layoutId, shapeId);

  // The context's canvas IS the target — we scale it ourselves.
  const targetW = canvasDef.w;
  const targetH = canvasDef.h;
  const scale = ctx.canvas.width / targetW;

  // Clear.
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // MERGE template elements with user overrides. The override is a DELTA:
  // it contains modified copies of template elements (matched by id) plus
  // any new elements the user added. We must merge here — not in the caller —
  // so that BOTH the studio preview AND the export see the same merged set.
  // (Previously the studio passed mergedElements but export passed only
  // overrides, which meant template stickers/text/frills were missing from
  // the exported file.)
  //
  // The strip-text setting (fix plan item 3) is applied here too, on the
  // lines the person has not edited — an edit made in Studio always wins,
  // and a frozen caption on a saved strip IS such an edit.
  const elements = resolveStripElements(template, elementsOverride);

  // Background: if the editor stored a "__background__" override element
  // (created by the Studio Background panel), use its base + overlays instead
  // of the template's defaults. This is how the background stays editable.
  let bgBase = template.background.base;
  let bgOverlays = template.background.overlays;
  const bgOverride = elements.find(
    (el) => el.type === "background" && el.id === "__background__"
  ) as (AnyElement & { base?: string; overlays?: typeof template.background.overlays }) | undefined;
  if (bgOverride) {
    if (typeof bgOverride.base === "string") bgBase = bgOverride.base;
    if (Array.isArray(bgOverride.overlays)) bgOverlays = bgOverride.overlays;
  }

  if (drawBg) {
    drawBackground(ctx, bgBase, bgOverlays, targetW * scale, targetH * scale, scale);
  }

  // Photo slots come from layouts.v2.json. v2 slots are positional (no id
  // field) — we use "photo-N" as the synthetic id for override matching.
  const slotOverrides = new Map<string, PhotoSlotElement>();
  for (const el of elements) {
    if (el.type === "photo-slot") slotOverrides.set((el as PhotoSlotElement).slotId, el as PhotoSlotElement);
  }

  slots.forEach((slot, i) => {
    const slotId = `photo-${i + 1}`;
    const override = slotOverrides.get(slotId);
    const photoSlot: PhotoSlotElement = override || {
      id: slotId,
      type: "photo-slot",
      slotId,
      photoIndex: i,
      shape: "rounded",
      ...template.photoFrame,
    };
    // A slot with its own filter keeps it; otherwise the family's grade.
    const withGrade: PhotoSlotElement = photoSlot.filter
      ? photoSlot
      : { ...photoSlot, filter: GRADE_FILTER[photoGradeOf(template)] };
    drawPhotoSlot(ctx, withGrade, slot, photos[i] ?? null, template.photoFrame, scale);
  });

  // The template's own text lines are planned once per render: each line is
  // placed in the header or footer band of THIS layout (planTextLayout), so
  // text can never sit on a photo, on another line, or past the strip edge.
  // Anchored stickers then keep their distance from the planned lines, and a
  // band that had to give way places its lines again.
  ctx.save();
  const textLayout = planTextLayout(ctx, elements, template, layoutId, shapeId);
  const stickerPlan = planStickers(ctx, elements, textLayout.bands, textLayout.placed, textLayout.plan, targetW, targetH);
  ctx.restore();
  // Remember where each planned line sits, so the editor outlines and
  // hit-tests it there rather than at its authored box.
  for (const el of elements) {
    if (el.type !== "text") continue;
    const planned = textLayout.plan.get(el.id);
    if (planned) {
      noteDrawnText(
        el,
        {
          x: planned.x ?? 0,
          y: planned.y ?? 0,
          w: planned.width ?? 0,
          h: planned.height ?? 0,
        },
        planned
      );
    }
  }
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && (window as any).__trackLayout) {
    (window as any).__lastLayout = {
      bands: textLayout.bands.map((b) => ({
        kind: b.kind,
        area: b.area,
        top: b.top,
        minTop: b.minTop,
        gaps: b.gaps,
        lines: b.lines.map((l) => ({ id: l.el.id, size: l.size, inkH: l.inkH })),
      })),
      stickers: [...stickerPlan].map(([id, g]) => ({ id, ...g })),
    };
  }
  for (const el of elements) {
    if (el.type === "background") continue;
    if (el.type === "photo-slot") continue; // already drawn above
    if (el.type === "sticker") {
      const sticker = el as StickerElement;
      drawSticker(ctx, sticker, scale, targetW, targetH, stickerPlan.get(sticker.id));
    }
    if (el.type === "frill") drawFrill(ctx, el as FrillElement, scale, targetW, targetH);
    if (el.type === "text") drawText(ctx, textLayout.plan.get(el.id) ?? (el as TextElement), scale);
    if (el.type === "image") drawImage(ctx, el as ImageElement, scale, targetW, targetH);
  }

  // --- Material passes (applied after all elements are drawn) ---
  // Paper grain: 4% opacity noise, multiply blend.
  if (drawBg) drawPaperGrain(ctx, targetW * scale, targetH * scale, scale);
  // Rounded strip corners in the family's radius — physical card feel. Only
  // on the opaque strip: a transparent export keeps its straight edges, and
  // the safe-margin guide needs the full rect.
  const familyRadius = FAMILY_RADIUS[familyOf(template)];
  if (!drawGuide && drawBg && familyRadius > 0) {
    drawStripCorners(ctx, targetW * scale, targetH * scale, familyRadius * scale, scale);
  }

  if (drawGuide) drawSafeMarginGuide(ctx, targetW, targetH, scale);
}

// Render at any scale onto a canvas of any size. Caller controls the canvas.
export function renderToCanvas(canvas: HTMLCanvasElement, options: RenderOptions, pixelScale = 1): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  const cv = getCanvasForLayout(options.layoutId, options.shapeId);
  canvas.width = Math.round(cv.w * pixelScale);
  canvas.height = Math.round(cv.h * pixelScale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderStrip(ctx, options);
  return ctx;
}

// Helper used by preview thumbnails and export: render to an offscreen
// canvas and return it. Never leaks the main display canvas.
export function renderToOffscreen(options: RenderOptions, pixelScale = 1): HTMLCanvasElement {
  const cv = getCanvasForLayout(options.layoutId, options.shapeId);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(cv.w * pixelScale);
  canvas.height = Math.round(cv.h * pixelScale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  renderStrip(ctx, options);
  return canvas;
}


// Dev-only: expose renderStrip and renderToOffscreen on window so the
// console can drive the renderer for debugging.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__renderStrip = renderStrip;
  (window as any).__renderToOffscreen = renderToOffscreen;
  (window as any).__loadAssetImage = loadAssetImage;
  (window as any).__awaitImage = awaitImage;
}

// The public surface the app imports (unchanged by the split).
export type { PhotoSource, RenderOptions } from "./types";
export { loadAssetImage, awaitImage, awaitFonts, fontUsesFor, getCSSFont } from "./assets";
export { resolveElementBox, resolveElementPos, resolveTextBox, resolveTextLine, roundRect } from "./draw";
export type { StickerAnchor } from "./draw";
