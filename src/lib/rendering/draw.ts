// Sunday Archive — element drawing: photos, text, stickers, frills, materials.
// One draw call per element type; the facade (renderer.ts) walks the merged
// element list and calls these in order.

import { PALETTE } from "@/lib/color";
import { SAFE_MARGIN_PX } from "@/lib/layouts";
import { drawPatternOverlay, drawLinearGradient, drawRadialGradient } from "./patterns";
import { imageCache, loadAssetImage, getCSSFont, expandDateTokens } from "./assets";
import { getLookedBitmap, gradePixels, photoSize, type Look, type PhotoImage } from "./photoBitmapCache";
import type { PhotoSource } from "./types";
import type {
  AnyElement,
  TextElement,
  PhotoSlotElement,
  PhotoFrame,
  StickerElement,
  FrillElement,
  ImageElement,
  Overlay,
} from "@/types";

export type StickerAnchor = "tl" | "tr" | "bl" | "br" | "tc";

// Where an element sits on a layout of this size: an anchored one hangs from
// its corner of the strip (or the top centre, for tape), at the margin of
// its family; anything else keeps its coordinates.
export function anchoredPos(
  el: Pick<AnyElement, "x" | "y" | "width" | "height"> & { anchor?: StickerAnchor; margin?: number },
  canvasW: number,
  canvasH: number
): { x: number; y: number } {
  if (!el.anchor) return { x: el.x ?? 0, y: el.y ?? 0 };
  const w = el.width ?? 100;
  const h = el.height ?? 100;
  const m = el.margin ?? 36;
  if (el.anchor === "tc") return { x: (canvasW - w) / 2, y: m };
  return {
    x: el.anchor.includes("l") ? m : canvasW - m - w,
    y: el.anchor.includes("t") ? m : canvasH - m - h,
  };
}

// The box an anchored sticker was last drawn in by the renderer when it had
// to step aside from a text line (planStickers). Kept per element so the
// studio hit-tests, outlines and drags the sticker as it is drawn.
const drawnStickerBox = new WeakMap<object, Rect4>();

/**
 * Box of an element on a canvas of this size, in layout units. Anchored
 * stickers hang from a corner (or the top centre, for tape) with a margin —
 * the rule per family — at their own size, unless the renderer stepped one
 * aside; everything else keeps its coordinates and size. Exported so the
 * studio editor works with the same box the renderer draws.
 */
export function resolveElementBox(
  el: Pick<AnyElement, "x" | "y" | "width" | "height"> & { anchor?: StickerAnchor; margin?: number },
  canvasW: number,
  canvasH: number
): Rect4 {
  if (!el.anchor) return { x: el.x ?? 0, y: el.y ?? 0, w: el.width ?? 100, h: el.height ?? 100 };
  const drawn = drawnStickerBox.get(el);
  if (drawn) return drawn;
  const pos = anchoredPos(el, canvasW, canvasH);
  return { x: pos.x, y: pos.y, w: el.width ?? 100, h: el.height ?? 100 };
}

/**
 * Position of an element on the current canvas: where resolveElementBox puts
 * its top-left corner.
 */
export function resolveElementPos(
  el: Pick<AnyElement, "x" | "y" | "width" | "height"> & { anchor?: StickerAnchor; margin?: number },
  canvasW: number,
  canvasH: number
): { x: number; y: number } {
  const box = resolveElementBox(el, canvasW, canvasH);
  return { x: box.x, y: box.y };
}

// Where the renderer last placed a text line on the layout being viewed. A
// template's lines are re-planned into the header and footer bands of each
// layout, so the place they are drawn can differ from their authored box;
// the studio outlines and hit-tests them where they are drawn.
const drawnTextBox = new WeakMap<object, Rect4>();
// The planned line itself (font size and width adapted to the layout), so a
// copy of it can be drawn elsewhere — the studio's drag overlay — exactly as
// the strip draws it.
const drawnTextLine = new WeakMap<object, TextElement>();

/** Called by the renderer with the planned box and line of a template text. */
export function noteDrawnText(el: object, box: Rect4, line?: TextElement): void {
  drawnTextBox.set(el, box);
  if (line) drawnTextLine.set(el, line);
}

/** The text as the strip last drew it: the planned line when the renderer
 * gave it one, otherwise the element itself. */
export function resolveTextLine(el: TextElement): TextElement {
  return drawnTextLine.get(el) ?? el;
}

/** The box a text is drawn in on a canvas of this size: its planned box when
 * the renderer gave it one, otherwise its own coordinates. */
export function resolveTextBox(
  el: Pick<AnyElement, "x" | "y" | "width" | "height">,
  canvasW: number,
  canvasH: number
): Rect4 {
  return drawnTextBox.get(el) ?? resolveElementBox(el, canvasW, canvasH);
}

// Die-cut pass: a paper silhouette just wider than the sticker, so every
// sticker reads as a cut-out sticker no matter its shape.
const silhouetteCache = new Map<string, HTMLCanvasElement>();
function stickerSilhouette(asset: string): HTMLCanvasElement | null {
  const hit = silhouetteCache.get(asset);
  if (hit) return hit;
  const img = loadAssetImage(asset);
  if (!img || img.naturalWidth === 0) return null;
  const off = document.createElement("canvas");
  off.width = img.naturalWidth;
  off.height = img.naturalHeight;
  const octx = off.getContext("2d");
  if (!octx) return null;
  octx.drawImage(img, 0, 0);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = PALETTE.paper;
  octx.fillRect(0, 0, off.width, off.height);
  silhouetteCache.set(asset, off);
  return off;
}
// Draw a photo "cover-fit" into a slot, with optional zoom/pan/filter.
function drawPhotoCover(
  ctx: CanvasRenderingContext2D,
  photo: PhotoSource,
  slot: { x: number; y: number; w: number; h: number },
  opts: {
    zoom?: number;
    panX?: number;
    panY?: number;
    filter?: "none" | "warm" | "film" | "bw" | "soft" | "cool";
  } = {}
) {
  const { x, y, w, h } = slot;
  // The editor draws a preview-sized copy when it has one; export draws the photo.
  const img = photo.preview ?? photo.img;
  if (!img || photoSize(img).w === 0) {
    // Placeholder for empty slot.
    ctx.save();
    ctx.fillStyle = "rgba(27, 26, 23, 0.06)";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(27, 26, 23, 0.32)";
    ctx.font = `${Math.max(14, w / 12)}px ${getCSSFont("Instrument Sans")}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("empty cut", x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const { w: iw, h: ih } = photoSize(img);
  const scale = Math.max(w / iw, h / ih) * (opts.zoom ?? 1);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2 + (opts.panX ?? 0) * w;
  const dy = y + (h - dh) / 2 + (opts.panY ?? 0) * h;

  ctx.save();
  // Clip to slot bounds. Filters applied per-iPad notes — never rely on
  // ctx.filter for the actual look, but for the "none" preset we skip it.
  if (opts.filter && opts.filter !== "none") {
    applyPhotoFilter(ctx, img, dx, dy, dw, dh, opts.filter);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  ctx.restore();
}

// The look is applied once per photo, look and size (photoBitmapCache); here
// it is only placed. The graded bitmap has the same pixels the per-render
// pass used to produce, so the strip is unchanged.
function applyPhotoFilter(
  ctx: CanvasRenderingContext2D,
  img: PhotoImage,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filter: Look
) {
  const w = Math.max(1, Math.round(dw));
  const h = Math.max(1, Math.round(dh));
  const graded = getLookedBitmap(img, filter, w, h, gradePixels);
  if (graded) {
    ctx.drawImage(graded, dx, dy, dw, dh);
    return;
  }
  // The photo could not be read (cross-origin): draw it ungraded.
  ctx.drawImage(img, dx, dy, dw, dh);
}


export function drawText(ctx: CanvasRenderingContext2D, el: TextElement, scale: number) {
  if (el.visible === false) return;
  const x = el.x ?? 0;
  const y = el.y ?? 0;
  const w = el.width ?? 528;
  const h = el.height ?? 240;
  const rotation = el.rotation ?? 0;
  // Expand {{date}} tokens to today's date.
  const text = expandDateTokens(el.text || "");

  // Center of the text box in canvas-pixel space.
  const cx = (x + w / 2) * scale;
  const cy = (y + h / 2) * scale;

  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;
  // Apply rotation around the text box center.
  if (rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  const fontSizeBase = el.fontSize ?? 60;
  const fontStyle = el.fontStyle ? `${el.fontStyle} ` : "";
  const weight = el.fontWeight ?? 500;
  const family = getCSSFont(el.fontFamily);
  // The text never spills out of its box: the width always fits. (A band
  // element's box comes from planTextLayout, which already set a font size
  // that fits; this is the safety net for a text placed by hand.)
  let fitSize = fontSizeBase;
  ctx.font = `${fontStyle}${weight} ${fitSize}px/${(el.lineHeight ?? 1.1)} ${family}`;
  const lsRaw = el.letterSpacing ?? 0;
  const textW =
    ctx.measureText(text).width + lsRaw * fitSize * Math.max(0, text.length - 1);
  if (textW > w && textW > 0) fitSize *= w / textW;
  const fontSize = Math.max(11, fitSize) * scale;
  ctx.font = `${fontStyle}${weight} ${fontSize}px/${(el.lineHeight ?? 1.1)} ${family}`;
  ctx.textAlign = el.align ?? "center";
  ctx.textBaseline = "middle";

  if (el.background) {
    const [py, px] = el.padding ?? [12, 18];
    const metrics = ctx.measureText(text);
    const tw = metrics.width + px * 2 * scale;
    const th = fontSize + py * 2 * scale;
    const bx = el.align === "right" ? cx + w * scale / 2 - tw : el.align === "left" ? cx - w * scale / 2 : cx - tw / 2;
    const by = cy - th / 2;
    ctx.save();
    ctx.fillStyle = el.background;
    ctx.fillRect(bx, by, tw, th);
    ctx.restore();
  }

  if (el.shadow) {
    ctx.shadowColor = el.shadow.color;
    ctx.shadowBlur = el.shadow.blur * scale;
    ctx.shadowOffsetX = el.shadow.x * scale;
    ctx.shadowOffsetY = el.shadow.y * scale;
  }

  // Draw the text at the box center. With rotation applied above, the text
  // rotates around (cx, cy). The `text` variable already has {{date}} tokens
  // expanded.
  ctx.fillStyle = el.color || PALETTE.ink;
  const letterSpacing = (el.letterSpacing ?? 0) * fontSize;

  if (letterSpacing > 0) {
    const widths: number[] = [];
    let total = 0;
    for (const ch of text) {
      const m = ctx.measureText(ch);
      widths.push(m.width);
      total += m.width + letterSpacing;
    }
    total -= letterSpacing;
    let startX = cx - total / 2;
    if (el.align === "left") startX = x * scale;
    if (el.align === "right") startX = (x + w) * scale - total;
    ctx.textAlign = "left";
    for (let i = 0; i < text.length; i++) {
      ctx.fillText(text[i], startX, cy);
      startX += widths[i] + letterSpacing;
    }
  } else {
    // Draw with textAlign center/left/right at the right x position.
    if (el.align === "left") {
      ctx.textAlign = "left";
      ctx.fillText(text, x * scale, cy);
    } else if (el.align === "right") {
      ctx.textAlign = "right";
      ctx.fillText(text, (x + w) * scale, cy);
    } else {
      ctx.textAlign = "center";
      ctx.fillText(text, cx, cy);
    }
  }

  if (el.outline) {
    ctx.lineWidth = el.outline.width * scale;
    ctx.strokeStyle = el.outline.color;
    ctx.lineJoin = "round";
    if (el.align === "left") {
      ctx.strokeText(text, x * scale, cy);
    } else if (el.align === "right") {
      ctx.strokeText(text, (x + w) * scale, cy);
    } else {
      ctx.strokeText(text, cx, cy);
    }
  }

  ctx.restore();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

// The contact shadow under a photo card is the same for every photo drawn
// into a slot of that size, and shadowBlur is one of the slowest canvas
// features on a phone. It is baked once per slot, scale and transform into a
// small sprite and blitted at whole pixels: the same pixels as drawing the
// shadow each time, for a fraction of the work.
interface ShadowSprite {
  canvas: HTMLCanvasElement;
  x: number; // whole-pixel blit position, in canvas px
  y: number;
}
const shadowSprites = new Map<string, ShadowSprite>();
const MAX_SHADOW_SPRITES = 24;

function contactShadowSprite(
  ctx: CanvasRenderingContext2D,
  slot: { x: number; y: number; w: number; h: number },
  radius: number,
  shadow: { color: string; blur: number; x: number; y: number }
): ShadowSprite | null {
  const m = ctx.getTransform();
  // The slot's bounds in canvas pixels under the transform in force.
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [ux, uy] of [
    [slot.x, slot.y],
    [slot.x + slot.w, slot.y],
    [slot.x, slot.y + slot.h],
    [slot.x + slot.w, slot.y + slot.h],
  ]) {
    const px = ux * m.a + uy * m.c + m.e;
    const py = ux * m.b + uy * m.d + m.f;
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }
  const pad = Math.ceil(shadow.blur * 2 + Math.abs(shadow.x) + Math.abs(shadow.y) + 3);
  const x = Math.floor(minX) - pad;
  const y = Math.floor(minY) - pad;
  const w = Math.ceil(maxX) + pad - x;
  const h = Math.ceil(maxY) + pad - y;
  if (!(w > 0 && h > 0) || w * h > 4_000_000) return null;

  // shadowBlur / shadowOffset ignore the CTM (they are device pixels), so the
  // transform's scale is applied to them by hand: the same shadow relative to
  // the slot at every render size.
  const tScale = Math.max(Math.abs(m.a), Math.abs(m.b)) || 1;
  const blur = shadow.blur * tScale;
  const offX = shadow.x * tScale;
  const offY = shadow.y * tScale;

  const key = [
    m.a, m.b, m.c, m.d, m.e, m.f,
    slot.x, slot.y, slot.w, slot.h, radius,
    shadow.color, shadow.blur, shadow.x, shadow.y,
  ].join("|");
  const hit = shadowSprites.get(key);
  if (hit) return hit;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const sctx = canvas.getContext("2d");
  if (!sctx) return null;
  // The same transform, moved to whole pixels: no resampling on the blit.
  sctx.setTransform(m.a, m.b, m.c, m.d, m.e - x, m.f - y);
  sctx.shadowColor = shadow.color;
  sctx.shadowBlur = blur;
  sctx.shadowOffsetX = offX;
  sctx.shadowOffsetY = offY;
  sctx.fillStyle = PALETTE.white;
  roundRect(sctx, slot.x, slot.y, slot.w, slot.h, radius);
  sctx.fill();

  const sprite: ShadowSprite = { canvas, x, y };
  if (shadowSprites.size >= MAX_SHADOW_SPRITES) {
    const oldest = shadowSprites.keys().next().value;
    if (oldest !== undefined) shadowSprites.delete(oldest);
  }
  shadowSprites.set(key, sprite);
  return sprite;
}

export function drawPhotoSlot(
  ctx: CanvasRenderingContext2D,
  el: PhotoSlotElement,
  slot: { x: number; y: number; w: number; h: number },
  photo: PhotoSource | null,
  frameDefault: PhotoFrame,
  scale: number
) {
  if (el.visible === false) return;
  const frame: PhotoFrame = {
    borderColor: el.borderColor ?? frameDefault.borderColor,
    borderWidth: el.borderWidth ?? frameDefault.borderWidth,
    cornerRadius: el.cornerRadius ?? frameDefault.cornerRadius,
    shadow: el.shadow ?? frameDefault.shadow,
  };
  const rotation = el.rotation ?? 0;
  // Center of the slot in canvas space — used as the rotation pivot.
  const cx = slot.x + slot.w / 2;
  const cy = slot.y + slot.h / 2;

  // Outer save: scale once so all slot coords (which are in 300dpi canvas
  // space, e.g. 600×1800) draw at the correct display size.
  ctx.save();
  ctx.scale(scale, scale);
  // Apply rotation around the slot center if the element has a rotation.
  if (rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  // Shadow + fill the photo card (white frame backing).
  // Per the design review: always apply a default contact shadow if the
  // template doesn't define one. This gives every photo depth.
  const shadow = frame.shadow ?? DEFAULT_CONTACT_SHADOW;
  const sprite = contactShadowSprite(ctx, slot, frame.cornerRadius, shadow);
  if (sprite) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sprite.canvas, sprite.x, sprite.y);
    ctx.restore();
  } else {
    // Shadow blur/offsets are device pixels (they ignore the ctx.scale above),
    // so the render scale is applied by hand — same shadow at every size.
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = shadow.blur * scale;
    ctx.shadowOffsetX = shadow.x * scale;
    ctx.shadowOffsetY = shadow.y * scale;
    ctx.fillStyle = PALETTE.white;
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, frame.cornerRadius);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  // Clip to the rounded rect, then draw the photo INSIDE this clip.
  ctx.save();
  roundRect(ctx, slot.x, slot.y, slot.w, slot.h, frame.cornerRadius);
  ctx.clip();
  if (photo) {
    drawPhotoCover(ctx, photo, slot, {
      zoom: el.zoom,
      panX: el.panX,
      panY: el.panY,
      filter: el.filter,
    });
  } else {
    drawPhotoCover(ctx, { img: null, width: slot.w, height: slot.h }, slot);
  }
  ctx.restore();

  // Border last so it sits on top of the photo.
  if (frame.borderWidth > 0) {
    ctx.lineWidth = frame.borderWidth;
    ctx.strokeStyle = frame.borderColor;
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, frame.cornerRadius);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSticker(
  ctx: CanvasRenderingContext2D,
  el: StickerElement,
  scale: number,
  canvasW: number,
  canvasH: number,
  // Where planStickers wants the sticker: the spot it stepped aside to.
  geometry?: Rect4
) {
  if (el.visible === false) return;
  const img = loadAssetImage(el.asset);
  if (!img || img.naturalWidth === 0) return;
  const w = (geometry?.w ?? el.width ?? 100) * scale;
  const h = (geometry?.h ?? el.height ?? 100) * scale;
  // Always resolved anew (never read back): a sticker that no longer has to
  // step aside goes back to its corner.
  const pos = geometry ? { x: geometry.x, y: geometry.y } : anchoredPos(el, canvasW, canvasH);
  if (el.anchor) drawnStickerBox.set(el, { x: pos.x, y: pos.y, w: geometry?.w ?? el.width ?? 100, h: geometry?.h ?? el.height ?? 100 });
  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;
  const cx = pos.x * scale + w / 2;
  const cy = pos.y * scale + h / 2;
  ctx.translate(cx, cy);
  ctx.rotate(((el.rotation ?? 0) * Math.PI) / 180);
  // Die-cut edge: a paper silhouette a touch wider than the sticker.
  const d = 4 * scale;
  const sil = stickerSilhouette(el.asset);
  if (sil) ctx.drawImage(sil, -w / 2 - d, -h / 2 - d, w + 2 * d, h + 2 * d);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export function drawImage(ctx: CanvasRenderingContext2D, el: ImageElement, scale: number, canvasW: number, canvasH: number) {
  if (el.visible === false || !el.src) return;
  let img = imageCache.get(el.src);
  if (!img) {
    img = new Image();
    img.crossOrigin = "anonymous";
    img.src = el.src;
    imageCache.set(el.src, img);
  }
  if (img.naturalWidth === 0) return;
  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;
  const pos = resolveElementPos(el, canvasW, canvasH);
  const cx = pos.x + (el.width ?? 100) / 2;
  const cy = pos.y + (el.height ?? 100) / 2;
  ctx.translate(cx * scale, cy * scale);
  ctx.rotate(((el.rotation ?? 0) * Math.PI) / 180);
  const w = (el.width ?? 100) * scale;
  const h = (el.height ?? 100) * scale;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export function drawFrill(ctx: CanvasRenderingContext2D, el: FrillElement, scale: number, canvasW: number, canvasH: number) {
  if (el.visible === false) return;
  const img = loadAssetImage(el.asset);
  if (!img || img.naturalWidth === 0) return;
  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;

  // Frill thickness in canvas units. Frill SVGs are designed to span one
  // edge of the strip; we use a small fixed thickness and let the image's
  // intrinsic pattern tile or stretch as the SVG's preserveAspectRatio
  // dictates. (The asset-pack frills all use preserveAspectRatio="none" or
  // are simple shapes that look fine stretched.)
  const SIDE_THICKNESS = 24;   // canvas units (~0.4 in at 300 dpi)
  const EDGE_THICKNESS = 32;   // canvas units for top/bottom strips

  if (el.edge === "frame") {
    // Film-bar style: a top + bottom horizontal strip.
    const stripH = Math.min(60, canvasH * 0.04);
    ctx.drawImage(img, 0, 0, canvasW * scale, stripH * scale);
    ctx.drawImage(img, 0, (canvasH - stripH) * scale, canvasW * scale, stripH * scale);
  } else if (el.edge === "sides") {
    // Left + right vertical strip, tiled at the frill's own aspect ratio so
    // the pattern repeats instead of stretching (design review).
    const sideW = SIDE_THICKNESS;
    const tileH = img.naturalHeight > 0 && img.naturalWidth > 0
      ? sideW * (img.naturalHeight / img.naturalWidth)
      : canvasH;
    for (let y = 0; y < canvasH; y += tileH) {
      const hTile = Math.min(tileH, canvasH - y);
      ctx.drawImage(img, 0, y * scale, sideW * scale, hTile * scale);
      ctx.drawImage(img, (canvasW - sideW) * scale, y * scale, sideW * scale, hTile * scale);
    }
  } else if (el.edge === "top") {
    ctx.drawImage(img, 0, 0, canvasW * scale, EDGE_THICKNESS * scale);
  } else if (el.edge === "bottom") {
    ctx.drawImage(img, 0, (canvasH - EDGE_THICKNESS) * scale, canvasW * scale, EDGE_THICKNESS * scale);
  }
  ctx.restore();
}

export function drawBackground(ctx: CanvasRenderingContext2D, base: string, overlays: Overlay[], w: number, h: number, renderScale = 1) {
  ctx.save();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  for (const raw of overlays) {
    // The design review: patterns and gradients are texture, never louder
    // than 20 percent, whatever the template asks for.
    const ov: Overlay =
      raw.type === "pattern" || raw.type === "linear-gradient" || raw.type === "radial-gradient"
        ? { ...raw, opacity: Math.min(raw.opacity ?? 1, 0.2) }
        : raw;
    if (ov.type === "pattern") drawPatternOverlay({ ctx, canvasW: w, canvasH: h, overlay: ov, renderScale });
    if (ov.type === "linear-gradient") drawLinearGradient({ ctx, canvasW: w, canvasH: h, overlay: ov });
    if (ov.type === "radial-gradient") drawRadialGradient({ ctx, canvasW: w, canvasH: h, overlay: ov });
    if (ov.type === "solid") {
      ctx.save();
      ctx.globalAlpha = ov.opacity ?? 1;
      ctx.fillStyle = ov.color || base;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

// --- Material passes (design review: paper grain, vignette, strip corners) ---

// Seeded noise so preview equals export. The tile is built per render scale:
// the 128 x 128 grid of values lives in LOGICAL units and each value is
// painted as a scale x scale block, so the grain has the same frequency at
// any canvas size (downsampling a 2x render recovers the 1x grain).
const grainTileCache = new Map<number, HTMLCanvasElement>();
function getGrainTile(renderScale: number): HTMLCanvasElement {
  const s = Math.max(1, Math.min(4, Math.round(renderScale)));
  const cached = grainTileCache.get(s);
  if (cached) return cached;
  const logical = 128;
  const tile = document.createElement("canvas");
  tile.width = logical * s;
  tile.height = logical * s;
  const tctx = tile.getContext("2d");
  if (!tctx) return tile;
  const imgData = tctx.createImageData(logical * s, logical * s);
  const data = imgData.data;
  // Seeded PRNG (mulberry32) — one value per logical cell, in the same order
  // whatever the scale, so every render size sees the same grain.
  let seed = 12345;
  const rng = () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let y = 0; y < logical; y += 1) {
    for (let x = 0; x < logical; x += 1) {
      const v = Math.round(rng() * 255);
      for (let by = 0; by < s; by += 1) {
        for (let bx = 0; bx < s; bx += 1) {
          const i = ((y * s + by) * logical * s + x * s + bx) * 4;
          data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
        }
      }
    }
  }
  tctx.putImageData(imgData, 0, 0);
  grainTileCache.set(s, tile);
  // A handful of scales is all the app uses; don't grow forever.
  if (grainTileCache.size > 4) {
    const oldest = grainTileCache.keys().next().value;
    if (oldest !== undefined) grainTileCache.delete(oldest);
  }
  return tile;
}

// Paper grain: 3-5% opacity noise over the entire strip, multiply blend.
export function drawPaperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, renderScale = 1) {
  const pattern = ctx.createPattern(getGrainTile(renderScale), "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = 0.04;
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// Rounded strip corners with a faint edge shadow — makes the strip feel like
// a physical card, not a flat rectangle. The radius follows the family.
// The pass is a blurred stroke around the whole strip on every render; at
// preview sizes it is painted once per canvas size and blitted (a blit at
// 0,0 of a canvas the same size is exact). Large (export) canvases paint
// directly: they render once, so a sprite would cost more than it saves.
const edgeSprites = new Map<string, HTMLCanvasElement>();
const MAX_EDGE_SPRITE_PIXELS = 1_500_000;
const MAX_EDGE_SPRITES = 4;

function paintStripEdge(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number, renderScale = 1) {
  ctx.save();
  // Clip to rounded rect so anything outside the corners is hidden.
  ctx.beginPath();
  if (typeof (ctx as any).roundRect === "function") {
    (ctx as any).roundRect(0, 0, w, h, radius);
  } else {
    // Fallback for older browsers.
    ctx.moveTo(radius, 0);
    ctx.lineTo(w - radius, 0);
    ctx.quadraticCurveTo(w, 0, w, radius);
    ctx.lineTo(w - radius, h - radius);
    ctx.quadraticCurveTo(w, h, w - radius, h);
    ctx.lineTo(radius, h);
    ctx.quadraticCurveTo(0, h, 0, h - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
  }
  ctx.clip();
  // Faint edge shadow inside the clip. shadowBlur and lineWidth are device
  // pixels, so they carry the render scale by hand: the same edge at every
  // render size.
  ctx.shadowColor = "rgba(27, 26, 23, 0.12)";
  ctx.shadowBlur = 8 * renderScale;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = "rgba(27, 26, 23, 0.06)";
  ctx.lineWidth = Math.max(1, renderScale);
  ctx.strokeRect(0, 0, w, h);
  ctx.restore();
}

export function drawStripCorners(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number, renderScale = 1) {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  let sprite: HTMLCanvasElement | null = null;
  if (cw * ch <= MAX_EDGE_SPRITE_PIXELS) {
    const key = `${cw}x${ch}:${w}:${h}:${radius}:${renderScale}`;
    sprite = edgeSprites.get(key) ?? null;
    if (!sprite) {
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const sctx = canvas.getContext("2d");
      if (sctx) {
        paintStripEdge(sctx, w, h, radius, renderScale);
        sprite = canvas;
        if (edgeSprites.size >= MAX_EDGE_SPRITES) {
          const oldest = edgeSprites.keys().next().value;
          if (oldest !== undefined) edgeSprites.delete(oldest);
        }
        edgeSprites.set(key, canvas);
      }
    }
  }
  if (sprite) {
    ctx.drawImage(sprite, 0, 0);
    return;
  }
  paintStripEdge(ctx, w, h, radius, renderScale);
}

// Default contact shadow under every photo — replaces the per-template
// optional shadow with a consistent, believable drop.
const DEFAULT_CONTACT_SHADOW = {
  color: "rgba(43,39,36,0.15)",
  blur: 10,
  x: 0,
  y: 4,
};

export function drawSafeMarginGuide(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number) {
  ctx.save();
  ctx.strokeStyle = "rgba(140, 74, 92, 0.5)";
  ctx.lineWidth = 1 * scale;
  ctx.setLineDash([8 * scale, 8 * scale]);
  ctx.strokeRect(SAFE_MARGIN_PX * scale, SAFE_MARGIN_PX * scale, (w - SAFE_MARGIN_PX * 2) * scale, (h - SAFE_MARGIN_PX * 2) * scale);
  ctx.restore();
}

// A box in layout units: x/y and size. Shared with the band planner.
export interface Rect4 {
  x: number;
  y: number;
  w: number;
  h: number;
}
