// Sunday Archive — text band planning and sticker avoidance.
// planTextLayout adapts the template's lines to the header/footer bands of
// the layout being rendered; planStickers keeps corner stickers off the ink.
// The facade calls both before it draws.

import { SAFE_MARGIN_PX, getLayoutEntry, getCanvasForLayout } from "@/lib/layouts";
import { getCSSFont, expandDateTokens } from "./assets";
import { anchoredPos, type Rect4 } from "./draw";
import type {
  AnyElement,
  TextElement,
  StickerElement,
  TemplateFile,
  LayoutId,
  ShapeId,
} from "@/types";

// --- Text layout: header / footer bands --------------------------------------
//
// A layout keeps two text bands that never touch the photos: the header zone
// above the first photo row and the footer zone under the last one. Every
// line a template authors is planned into one of them on EVERY layout: a
// line centred above the first photo row of its own layout is header text,
// anything else is footer text. Each band is laid out as ONE stack of lines,
// measured with the real font metrics:
//   • every line is width-fitted to the zone (with a small inset from each
//     side), so nothing is cut off at a strip edge;
//   • when the band is too short the whole stack shrinks, so the lines keep
//     their designed size ratio and rhythm instead of colliding;
//   • the margins the template designed around the stack place it — on the
//     template's own layout every line lands back where the template drew
//     it, unless that spot was on a photo.
// An anchored sticker then keeps its distance from the planned lines (see
// planStickers). A text added by the user (an id the template does not know)
// is not planned: it stays where it was put.

// Free space kept between text and a photo (a photo's drop shadow reaches
// about 14 px past its slot) and the smallest gap kept between two lines.
const PHOTO_CLEARANCE = 24;
const MIN_LINE_GAP = 6;
// The smallest font a band shrinks a line to (drawText's own floor), and
// how far a stack may sit past the edge of its area before that counts as
// "drawn outside" rather than a rounding slip.
const MIN_FONT_PX = 11;
const MARGIN_TOLERANCE = 6;
// A sticker keeps this much room from the ink of a line, measured to the
// edge of its paper silhouette (4 px wider than the sticker). A sticker
// that has to step aside never comes closer to the strip edge than the
// safe margin less a little; past that, the text stack under (over) it
// lifts first — never nearer than STACK_MIN_TOP to the top of its area —
// and the sticker shrinks only as the last resort.
const STICKER_CLEARANCE = 6;
const STICKER_DIE_CUT = 4;
const STICKER_EDGE_ROOM = Math.round(SAFE_MARGIN_PX * (2 / 3));
const STACK_MIN_TOP = 4;
// A sticker that would still have to give more than this share of its height
// sits across the line: it keeps its corner and the line gives width.
const STICKER_DEEP = 0.3;
// The least share of its zone a band may be narrowed to.
const STICKER_MIN_SHARE = 0.35;


// Ink extents of one line, relative to the centre it is drawn at, as
// fractions of its font size; plus its advance at a 100 px font size.
interface LineMetrics {
  advance100: number;
  above: number;
  below: number;
}

// A line of a band: its measurements and the size the stack finally gives it.
interface BandLine {
  el: TextElement;
  metrics: LineMetrics;
  // Where the template drew the line's centre on its own layout.
  designedCy: number;
  authoredSize: number;
  // The size that fits the zone width.
  fittedSize: number;
  size: number;
  inkH: number;
}

type BandKind = "header" | "footer";

// A line as it is finally placed: where its characters run, so the ink can
// be asked for over a horizontal range.
interface PlacedLine {
  text: string;
  font: string;
  // The "middle" anchor the line is drawn at.
  cy: number;
  xStart: number;
  xEnd: number;
  // Space between characters when the line is drawn character by character.
  spacing: number;
}

interface TextBand {
  kind: BandKind;
  // The zone the band was planned in, and the lines' boxes inside it
  // (inset from each side).
  zone: Rect4;
  box: { x: number; width: number };
  // The vertical area the stack may fill.
  area: Rect4;
  lines: BandLine[];
  gaps: number[];
  // Distance from the area's top to the ink of the first line, and the
  // least it may become when a sticker asks the stack to lift.
  top: number;
  minTop: number;
  // Plan the same lines again, into a narrower zone (a sticker that keeps
  // its corner leaves the rest of the zone to the lines).
  replan: ((zone: Rect4) => TextBand) | null;
}

// Measure a line with the font and the baseline it is drawn with:
// drawText draws with textBaseline "middle", so the ink extents are read
// relative to that anchor directly (the browser places "middle" by its own
// font metrics — deriving it from the font box is off by several pixels).
function measureLine(ctx: CanvasRenderingContext2D, el: TextElement): LineMetrics {
  const text = expandDateTokens(el.text || "");
  const style = el.fontStyle ? `${el.fontStyle} ` : "";
  ctx.font = `${style}${el.fontWeight ?? 500} 100px/${el.lineHeight ?? 1.1} ${getCSSFont(el.fontFamily)}`;
  ctx.textBaseline = "middle";
  // Letter-spaced text is drawn character by character: its extent is the
  // character widths plus the spacing, which can exceed the string width.
  let perChar = 0;
  for (const ch of text) perChar += ctx.measureText(ch).width;
  const m = ctx.measureText(text);
  const spacing = (el.letterSpacing ?? 0) * 100 * Math.max(0, text.length - 1);
  return {
    advance100: Math.max(m.width, perChar) + spacing,
    above: Math.max(0, m.actualBoundingBoxAscent || 0) / 100,
    below: Math.max(0, m.actualBoundingBoxDescent || 0) / 100,
  };
}

// The area a band may use on a layout. A header zone may reach down to just
// above the first photo row when the zone alone is too short (templates
// title their strip right over the photos); a footer starts after the last
// row's shadow at the earliest.
function bandArea(
  zone: Rect4 | null,
  slots: Rect4[],
  canvasH: number,
  kind: BandKind
): Rect4 {
  if (!zone || !slots.length) {
    return zone ?? { x: 36, y: 0, w: 0, h: canvasH };
  }
  const firstTop = Math.min(...slots.map((s) => s.y));
  const lastBottom = Math.max(...slots.map((s) => s.y + s.h));
  if (kind === "header") {
    return { x: zone.x, y: zone.y, w: zone.w, h: Math.max(zone.h, firstTop - PHOTO_CLEARANCE - zone.y) };
  }
  const top = Math.max(zone.y, lastBottom + PHOTO_CLEARANCE);
  return { x: zone.x, y: top, w: zone.w, h: zone.y + zone.h - top };
}

// Plan the lines of one band as a stack. `ownArea` is the band's area on
// the template's own layout (where its margins were designed), `targetArea`
// the one to fill.
function planBand(
  ctx: CanvasRenderingContext2D,
  // Top line first.
  els: TextElement[],
  kind: BandKind,
  zone: Rect4,
  ownArea: Rect4,
  targetArea: Rect4,
  designedCy: (el: TextElement) => number,
  sameLayout: boolean
): TextBand {
  const pad = Math.min(12, Math.max(4, targetArea.h * 0.08));
  const inset = Math.round(zone.w * 0.03);
  const box = { x: zone.x + inset, width: zone.w - inset * 2 };
  const maxWidth = box.width;

  // Measure every line and fit it to the zone width. A smaller line set
  // under a line that had to shrink follows it down — the designed size
  // ratio survives — but never below 60 % of its own fitted size.
  const lines: BandLine[] = els.map((el) => {
    const metrics = measureLine(ctx, el);
    const authoredSize = el.fontSize ?? 60;
    const fittedSize =
      metrics.advance100 > 0 ? Math.min(authoredSize, (maxWidth * 100) / metrics.advance100) : authoredSize;
    return { el, metrics, designedCy: designedCy(el), authoredSize, fittedSize, size: fittedSize, inkH: 0 };
  });
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const cur = lines[i];
    if (cur.authoredSize < prev.authoredSize) {
      cur.size = Math.min(
        cur.fittedSize,
        Math.max(prev.size * (cur.authoredSize / prev.authoredSize), cur.fittedSize * 0.6)
      );
    }
  }
  const inkH = (l: BandLine) => (l.metrics.above + l.metrics.below) * l.size;
  for (const l of lines) l.inkH = inkH(l);

  // The ink-to-ink distance between two lines where the template drew
  // them, shrunk along with the lines.
  const gaps: number[] = [];
  for (let i = 0; i + 1 < lines.length; i++) {
    const a = lines[i];
    const b = lines[i + 1];
    const designedGap =
      b.designedCy - b.metrics.above * b.authoredSize - (a.designedCy + a.metrics.below * a.authoredSize);
    const shrink = (a.size / a.authoredSize + b.size / b.authoredSize) / 2;
    gaps.push(Math.max(MIN_LINE_GAP, designedGap * shrink));
  }
  const stackH = () => lines.reduce((sum, l) => sum + l.inkH, 0) + gaps.reduce((sum, g) => sum + g, 0);

  // The margins the template designed around the stack, inside its own
  // area. A negative one means the template drew the stack past its area
  // (over a photo, or in the gap next to it): that side only gets the pad.
  const designedTop = Math.min(...lines.map((l) => l.designedCy - l.metrics.above * l.authoredSize));
  const designedBottom = Math.max(...lines.map((l) => l.designedCy + l.metrics.below * l.authoredSize));
  const marginTop = designedTop - ownArea.y;
  const marginBottom = ownArea.y + ownArea.h - designedBottom;
  // A few pixels past the edge is a rounding slip, not a design choice.
  const baseTop = marginTop < -MARGIN_TOLERANCE ? pad : 0;
  const baseBottom = marginBottom < -MARGIN_TOLERANCE ? pad : 0;

  // Too tall for the band: shrink the whole stack, lines and gaps together.
  const avail = Math.max(1, targetArea.h - baseTop - baseBottom);
  let height = stackH();
  if (height > avail) {
    const f = avail / height;
    for (const l of lines) {
      l.size = Math.max(MIN_FONT_PX, l.size * f);
      l.inkH = inkH(l);
    }
    for (let i = 0; i < gaps.length; i++) gaps[i] *= f;
    height = stackH();
  }

  // Where the stack sits. The free space is split in the proportion of the
  // designed margins — on the template's own layout that puts the stack
  // back exactly where it was designed. Elsewhere the anchor is pulled
  // half-way to the centre of the band, so a stack designed against the
  // edge of a short footer does not hug the edge of a tall one.
  const free = Math.max(0, targetArea.h - height);
  const weightTop = Math.max(0, marginTop);
  const weightBottom = Math.max(0, marginBottom);
  const anchoredTop = weightTop + weightBottom > 0 ? weightTop / (weightTop + weightBottom) : 0.5;
  const anchor = sameLayout ? anchoredTop : anchoredTop + (0.5 - anchoredTop) * 0.5;
  const extra = Math.max(0, free - baseTop - baseBottom);
  const top = Math.min(baseTop + extra * anchor, free - baseBottom);

  return { kind, zone, box, area: targetArea, lines, gaps, top, minTop: STACK_MIN_TOP, replan: null };
}

// Put a band's lines into the plan: each line's ink starts where the
// previous one's ends. Returns the placed lines.
function placeBand(
  ctx: CanvasRenderingContext2D,
  band: TextBand,
  plan: Map<string, TextElement>
): PlacedLine[] {
  const placed: PlacedLine[] = [];
  let inkTop = band.area.y + band.top;
  band.lines.forEach((l, i) => {
    const cy = inkTop + l.metrics.above * l.size;
    const boxH = (l.el.height ?? 240) * (l.size / l.authoredSize);
    const text = expandDateTokens(l.el.text || "");
    const style = l.el.fontStyle ? `${l.el.fontStyle} ` : "";
    ctx.font = `${style}${l.el.fontWeight ?? 500} ${l.size}px/${l.el.lineHeight ?? 1.1} ${getCSSFont(l.el.fontFamily)}`;
    ctx.textBaseline = "middle";
    // Where the characters run: the line's advance, at its alignment.
    const letterSpacing = l.el.letterSpacing ?? 0;
    const spacing = letterSpacing > 0 ? letterSpacing * l.size : 0;
    let total = ctx.measureText(text).width;
    if (spacing > 0) {
      total = 0;
      for (const ch of text) total += ctx.measureText(ch).width + spacing;
      total -= spacing;
    }
    const left = band.box.x;
    const right = band.box.x + band.box.width;
    let xStart = left + (right - left - total) / 2;
    if (l.el.align === "left") xStart = left;
    else if (l.el.align === "right") xStart = right - total;
    plan.set(l.el.id, {
      ...l.el,
      x: left,
      width: band.box.width,
      y: cy - boxH / 2,
      height: boxH,
      fontSize: l.size,
    });
    placed.push({ text, font: ctx.font, cy, xStart, xEnd: xStart + total, spacing });
    inkTop += l.inkH + (band.gaps[i] ?? 0);
  });
  return placed;
}

function placeBands(ctx: CanvasRenderingContext2D, bands: TextBand[], plan: Map<string, TextElement>): PlacedLine[] {
  return bands.flatMap((band) => placeBand(ctx, band, plan));
}

// Ink of the characters of a placed line that run through a horizontal range.
function inkThrough(
  ctx: CanvasRenderingContext2D,
  line: PlacedLine,
  x0: number,
  x1: number
): { top: number; bottom: number } | null {
  ctx.font = line.font;
  ctx.textBaseline = "middle";
  let x = line.xStart;
  let top = 0;
  let bottom = 0;
  let hit = false;
  for (const ch of line.text) {
    const m = ctx.measureText(ch);
    if (ch.trim() && x + m.width > x0 && x < x1) {
      const inkTop = line.cy - (m.actualBoundingBoxAscent || 0);
      top = hit ? Math.min(top, inkTop) : inkTop;
      bottom = Math.max(bottom, line.cy + (m.actualBoundingBoxDescent || 0));
      hit = true;
    }
    x += m.width + line.spacing;
  }
  return hit ? { top, bottom } : null;
}

// Plan the template's text lines into the header and footer bands of the
// layout being rendered. The plan holds the adapted element for each
// planned id; every other text is drawn as it is.
export function planTextLayout(
  ctx: CanvasRenderingContext2D,
  elements: AnyElement[],
  template: TemplateFile,
  layoutId: LayoutId,
  shapeId: ShapeId
): { plan: Map<string, TextElement>; bands: TextBand[]; placed: PlacedLine[] } {
  const plan = new Map<string, TextElement>();
  const ownLayout = getLayoutEntry(template.layout.id, template.layout.shape);
  const target = getLayoutEntry(layoutId, shapeId);
  const ownCanvas = getCanvasForLayout(template.layout.id, template.layout.shape);
  const templateTextIds = new Set(template.elements.filter((el) => el.type === "text").map((el) => el.id));

  // 4×1 templates author their sign-off in the bottom band of the tall
  // 2×6 strip; the 4×1 layout folds that band into its footer zone — a
  // line's top travels by the band ratio and keeps its box height.
  const bandStart = ownCanvas.h * 0.83;
  const bandH = ownCanvas.h * 0.17;
  const centreOf = (el: TextElement) => (el.y ?? 0) + (el.height ?? 240) / 2;
  const designedCy = (el: TextElement): number => {
    const y = el.y ?? 0;
    const h = el.height ?? 240;
    const ownFooter = ownLayout.footer;
    if (template.layout.id === "4x1" && ownFooter && y + h / 2 >= bandStart) {
      return ownFooter.y + ((y - bandStart) / bandH) * ownFooter.h + Math.min(h, ownFooter.h) / 2;
    }
    return y + h / 2;
  };

  // Header text: centred above the first photo row of the template's own
  // layout. Everything else is footer text.
  const firstPhotoTop = ownLayout.slots[0]?.y ?? ownCanvas.h * 0.2;
  const headerLines: TextElement[] = [];
  const footerLines: TextElement[] = [];
  for (const el of elements) {
    if (el.type !== "text" || !templateTextIds.has(el.id)) continue;
    if (el.visible === false || !expandDateTokens(el.text || "").trim()) continue;
    (centreOf(el) < firstPhotoTop ? headerLines : footerLines).push(el);
  }

  const sameLayout = layoutId === template.layout.id && shapeId === template.layout.shape;
  const bands: TextBand[] = [];
  const kinds: Array<{ kind: BandKind; lines: TextElement[] }> = [
    { kind: "header", lines: headerLines },
    { kind: "footer", lines: footerLines },
  ];
  for (const { kind, lines } of kinds) {
    const zone = (kind === "header" ? target.header : target.footer) as Rect4 | null;
    if (!lines.length || !zone) continue;
    const sorted = [...lines].sort((a, b) => designedCy(a) - designedCy(b));
    const ownArea = bandArea(
      (kind === "header" ? ownLayout.header : ownLayout.footer) as Rect4 | null,
      ownLayout.slots,
      ownCanvas.h,
      kind
    );
    const targetArea = bandArea(zone, target.slots, 0, kind);
    const band = planBand(ctx, sorted, kind, zone, ownArea, targetArea, designedCy, sameLayout);
    band.replan = (narrow) => {
      const replanned = planBand(ctx, sorted, kind, narrow, ownArea, targetArea, designedCy, sameLayout);
      replanned.replan = band.replan;
      return replanned;
    };
    bands.push(band);
  }
  const placed = placeBands(ctx, bands, plan);
  return { plan, bands, placed };
}

// An anchored sticker never sits on text. A sticker whose paper silhouette
// comes closer than STICKER_CLEARANCE to the ink of the characters that run
// through it is settled in three steps, each only when the one before could
// not help:
//   1. it steps toward its corner of the strip, never nearer the strip edge
//      than STICKER_EDGE_ROOM;
//   2. the stack of the band it approached lifts off (sinks below) its end
//      of the area, never nearer than its minimum top, and its lines are
//      placed again;
//   3. a sticker that would still sit across a line — more than STICKER_DEEP
//      of its own height — keeps its corner at full size and the band's lines
//      are planned again into the width it leaves free (a title beside a
//      tape, a sign-off between two stickers); a shallow graze is settled by
//      the sticker shrinking around its anchored corner instead.
//
// Returns the geometry of every sticker that had to move; un-anchored
// stickers (dragged in the studio) and stickers clear of every line keep
// theirs.
export function planStickers(
  ctx: CanvasRenderingContext2D,
  elements: AnyElement[],
  bands: TextBand[],
  placed: PlacedLine[],
  plan: Map<string, TextElement>,
  canvasW: number,
  canvasH: number
): Map<string, Rect4> {
  const out = new Map<string, Rect4>();
  const boxes = elements
    .filter((el) => el.type === "sticker")
    .map((el) => stickerBox(el as StickerElement, canvasW, canvasH))
    .filter((b) => b.el.visible !== false && b.el.anchor);
  if (!boxes.length) return out;
  const bandOf = (kind: BandKind) => bands.find((b) => b.kind === kind) ?? null;
  const stepRoom = (b: StickerBox) => Math.max(0, b.down ? canvasH - STICKER_EDGE_ROOM - b.y1 : b.y0 - STICKER_EDGE_ROOM);

  // 1 + 2. What every sticker lacks, and what each band can give.
  const lift: Record<BandKind, number> = { header: 0, footer: 0 };
  for (const b of boxes) {
    const short = stickerShortfall(ctx, b, placed) - stepRoom(b);
    if (short > 0) lift[b.kind] = Math.max(lift[b.kind], short);
  }
  const given: Record<BandKind, number> = { header: 0, footer: 0 };
  for (const band of bands) {
    if (lift[band.kind] <= 0) continue;
    const stack = band.lines.reduce((sum, l) => sum + l.inkH, 0) + band.gaps.reduce((sum, g) => sum + g, 0);
    const room = band.kind === "footer" ? band.top - band.minTop : band.area.h - stack - band.top;
    given[band.kind] = Math.min(lift[band.kind], Math.max(0, room));
    band.top += band.kind === "footer" ? -given[band.kind] : given[band.kind];
  }

  // 3. Deep overlaps: the band gives width instead.
  const narrowed: Record<BandKind, boolean> = { header: false, footer: false };
  for (const kind of ["header", "footer"] as const) {
    const band = bandOf(kind);
    if (!band || !band.replan) continue;
    const inBand = boxes.filter((b) => b.kind === kind && b.y1 > band.area.y && b.y0 < band.area.y + band.area.h);
    const deep = inBand.filter((b) => stickerShortfall(ctx, b, placed) - stepRoom(b) - given[kind] > STICKER_DEEP * b.h);
    if (!deep.length) continue;
    // The free width between the stickers hanging on the left and on the
    // right of this band; a side without a sticker stays open.
    const inset = Math.round(band.zone.w * 0.03);
    const left = band.zone.x + inset;
    const right = band.zone.x + band.zone.w - inset;
    const leftEdge = Math.max(left, ...inBand.filter((b) => b.el.anchor?.includes("l")).map((b) => b.x1 + STICKER_CLEARANCE));
    const rightEdge = Math.min(right, ...inBand.filter((b) => b.el.anchor?.includes("r")).map((b) => b.x0 - STICKER_CLEARANCE));
    // Not worth a title the size of a footnote: a band that narrow keeps its
    // lines and the sticker shrinks instead.
    if (rightEdge - leftEdge < band.zone.w * STICKER_MIN_SHARE) continue;
    const index = bands.indexOf(band);
    bands[index] = band.replan({ x: leftEdge, y: band.zone.y, w: rightEdge - leftEdge, h: band.zone.h });
    narrowed[kind] = true;
  }
  // The lines are placed again as they now stand; every sticker's final
  // geometry is measured against those, not against the lines as first planned.
  let lines = placed;
  if (given.header || given.footer || narrowed.header || narrowed.footer) lines = placeBands(ctx, bands, plan);

  // Final geometry of every sticker that is not clear of the lines as placed
  // (the lines already carry whatever their band gave). What stepping toward
  // the corner cannot clear, the sticker gives by shrinking.
  for (const b of boxes) {
    const need = stickerShortfall(ctx, b, lines);
    if (need <= 0) continue;
    const step = Math.min(need, stepRoom(b));
    const short = Math.max(0, need - step);
    let w = b.w;
    let h = b.h;
    let x = b.pos.x;
    let y = b.pos.y + (b.down ? step : -step);
    if (short > 0) {
      // Its far edge stays where the step put it, so the edge facing the
      // text recedes.
      const f = Math.max(0.6, 1 - short / b.h);
      w *= f;
      h *= f;
      x = anchoredPos({ ...b.el, width: w, height: h }, canvasW, canvasH).x;
      y += b.down ? b.h - h : 0;
    }
    out.set(b.el.id, { x, y, w, h });
  }
  return out;
}

// A sticker as the lines see it: its box, grown by its rotation and by its
// paper silhouette, with the direction it steps in.
interface StickerBox {
  el: StickerElement;
  w: number;
  h: number;
  pos: { x: number; y: number };
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  // A sticker hung from a bottom corner steps down, one from the top steps up.
  down: boolean;
  kind: BandKind;
}

function stickerBox(sticker: StickerElement, canvasW: number, canvasH: number): StickerBox {
  const w = sticker.width ?? 100;
  const h = sticker.height ?? 100;
  const pos = anchoredPos(sticker, canvasW, canvasH);
  // A rotated sticker's bounding box grows past its box.
  const rad = ((sticker.rotation ?? 0) * Math.PI) / 180;
  const infX = (Math.abs(Math.cos(rad)) * w + Math.abs(Math.sin(rad)) * h - w) / 2 + STICKER_DIE_CUT;
  const infY = (Math.abs(Math.sin(rad)) * w + Math.abs(Math.cos(rad)) * h - h) / 2 + STICKER_DIE_CUT;
  const down = !!sticker.anchor?.includes("b");
  return {
    el: sticker,
    w,
    h,
    pos,
    x0: pos.x - infX,
    y0: pos.y - infY,
    x1: pos.x + w + infX,
    y1: pos.y + h + infY,
    down,
    kind: down ? "footer" : "header",
  };
}

// How far the sticker still is from clearing every line that runs through
// it: the distance to the ink of the characters over it, plus the clearance.
function stickerShortfall(ctx: CanvasRenderingContext2D, b: StickerBox, placed: PlacedLine[]): number {
  let need = 0;
  for (const line of placed) {
    if (line.xEnd <= b.x0 - STICKER_CLEARANCE || line.xStart >= b.x1 + STICKER_CLEARANCE) continue;
    const ink = inkThrough(ctx, line, b.x0 - STICKER_CLEARANCE, b.x1 + STICKER_CLEARANCE);
    if (!ink) continue;
    need = Math.max(need, (b.down ? ink.bottom - b.y0 : b.y1 - ink.top) + STICKER_CLEARANCE);
  }
  return need;
}
