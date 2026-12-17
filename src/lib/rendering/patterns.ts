// Sunday Archive — pattern tile drawers for Canvas 2D.
// Re-implements each pattern from pattern-specs.json so colour, scale,
// rotation and opacity stay editable (you can't recolour an SVG <image>).

import type { Overlay } from "@/types";

interface PatternCtx {
  ctx: CanvasRenderingContext2D;
  canvasW: number;
  canvasH: number;
  overlay: Overlay;
  /** Physical pixels per logical unit of this render. Tiles must grow with it. */
  renderScale?: number;
}

const TILE_SIZES: Record<string, number> = {
  "polka-dots": 48,
  gingham: 48,
  checker: 48,
  stripes: 32,
  "denim-lines": 12,
  plaid: 60,
  "neon-grid": 44,
  "tiny-dots": 40,
  "stars-night": 70,
  "paper-grain": 64,
  snowfall: 56,
  "candy-stripe": 36,
  "falling-leaves": 64,
};

function drawPattern(id: string): (c: CanvasRenderingContext2D, color: string, secondary: string, size: number) => void {
  const base = TILE_SIZES[id] || 48;
  switch (id) {
    case "polka-dots":
      return (c, color, _secondary, size = base) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(size / 4, size / 4, size / 9.6, 0, Math.PI * 2);
        c.arc((3 * size) / 4, (3 * size) / 4, size / 9.6, 0, Math.PI * 2);
        c.fill();
      };
    case "gingham":
      return (c, color, _secondary, size = base) => {
        c.globalAlpha = 0.32;
        c.fillStyle = color;
        c.fillRect(0, 0, size / 2, size);
        c.fillRect(0, 0, size, size / 2);
        c.globalAlpha = 1;
      };
    case "checker":
      return (c, color, _secondary, size = base) => {
        c.fillStyle = color;
        c.fillRect(0, 0, size / 2, size / 2);
        c.fillRect(size / 2, size / 2, size / 2, size / 2);
      };
    case "stripes":
      return (c, color, _secondary, size = base) => {
        c.fillStyle = color;
        c.fillRect(0, 0, size / 2, size);
      };
    case "denim-lines":
      return (c, color, _secondary, size = base) => {
        c.globalAlpha = 0.12;
        c.fillStyle = color;
        c.fillRect(0, 0, size / 6, size);
        c.globalAlpha = 1;
      };
    case "plaid":
      return (c, color, _secondary, size = base) => {
        c.globalAlpha = 0.12;
        c.fillStyle = color;
        c.fillRect(0, 0, size / 5, size);
        c.fillRect(0, 0, size, size / 5);
        c.globalAlpha = 1;
      };
    case "neon-grid":
      return (c, color, _secondary, size = base) => {
        c.strokeStyle = color;
        c.globalAlpha = 0.25;
        c.lineWidth = Math.max(1, size / 22);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(size, 0);
        c.moveTo(0, 0);
        c.lineTo(0, size);
        c.stroke();
        c.globalAlpha = 1;
      };
    case "tiny-dots":
      return (c, color, _secondary, size = base) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(size / 2, size / 2, size / 13, 0, Math.PI * 2);
        c.fill();
      };
    case "stars-night":
      return (c, color, _secondary, size = base) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(size / 5, size / 3.5, size / 35, 0, Math.PI * 2);
        c.arc((5 * size) / 7, (5 * size) / 7, size / 46.7, 0, Math.PI * 2);
        c.arc(size / 2, size / 9, size / 70, 0, Math.PI * 2);
        c.fill();
      };
    case "paper-grain":
      return (c, color, _secondary, size = base) => {
        c.globalAlpha = 0.08;
        c.fillStyle = color;
        [[size / 8, size / 5], [(5 * size) / 8, (3 * size) / 6], [size / 3, (5 * size) / 6]].forEach(
          ([x, y]) => {
            c.beginPath();
            c.arc(x, y, size / 80, 0, Math.PI * 2);
            c.fill();
          }
        );
        c.globalAlpha = 1;
      };
    case "snowfall":
      // Flakes of a few sizes, scattered so no grid shows through. The tile
      // edges avoid any dot centre, so it repeats without seams.
      return (c, color, _secondary, size = base) => {
        c.fillStyle = color;
        [
          [0.12, 0.18, 0.02],
          [0.62, 0.08, 0.032],
          [0.86, 0.42, 0.022],
          [0.32, 0.46, 0.014],
          [0.55, 0.72, 0.026],
          [0.12, 0.86, 0.03],
          [0.82, 0.9, 0.016],
        ].forEach(([x, y, r]) => {
          c.beginPath();
          c.arc(x * size, y * size, r * size, 0, Math.PI * 2);
          c.fill();
        });
      };
    case "candy-stripe":
      // 45-degree stripes, period a third of the tile, drawn as wrapping
      // parallelograms so the tile repeats seamlessly.
      return (c, color, _secondary, size = base) => {
        const p = size / 3;
        const w = p / 2;
        c.fillStyle = color;
        for (let k = -2; k <= 2; k += 1) {
          const o = k * p;
          c.beginPath();
          c.moveTo(o, 0);
          c.lineTo(o + size, size);
          c.lineTo(o + size + w, size);
          c.lineTo(o + w, 0);
          c.closePath();
          c.fill();
        }
      };
    case "falling-leaves":
      // Pointed ovals (two quadratic curves) at scattered positions and
      // angles, like leaves mid-fall.
      return (c, color, _secondary, size = base) => {
        const leaf = (x: number, y: number, len: number, deg: number) => {
          c.save();
          c.translate(x, y);
          c.rotate((deg * Math.PI) / 180);
          const w = len * 0.42;
          c.beginPath();
          c.moveTo(0, -len / 2);
          c.quadraticCurveTo(w, 0, 0, len / 2);
          c.quadraticCurveTo(-w, 0, 0, -len / 2);
          c.closePath();
          c.fillStyle = color;
          c.fill();
          c.restore();
        };
        leaf(0.25 * size, 0.3 * size, 0.16 * size, -30);
        leaf(0.72 * size, 0.55 * size, 0.2 * size, 20);
        leaf(0.4 * size, 0.86 * size, 0.14 * size, 60);
        leaf(0.9 * size, 0.15 * size, 0.12 * size, -15);
      };
    default:
      return () => {};
  }
}

export function drawPatternOverlay({ ctx, overlay, renderScale = 1 }: PatternCtx): void {
  const id = overlay.pattern || "";
  const color = overlay.color || "#FFFFFF";
  const secondary = overlay.secondaryColor || "#FBF7F2";
  // The tile is sized in LOGICAL units and multiplied by the render scale, so
  // a pattern covers the same fraction of the strip in the editor preview and
  // in the 1x / 2x export file. It used to be a fixed pixel size, which is
  // what made patterns come out half-size in saved images.
  const size = Math.max(1, Math.round((TILE_SIZES[id] || 48) * (overlay.scale ?? 1) * renderScale));

  const draw = drawPattern(id);
  const tile = document.createElement("canvas");
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext("2d");
  if (!tctx) return;
  tctx.fillStyle = secondary;
  tctx.fillRect(0, 0, size, size);
  draw(tctx, color, secondary, size);

  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) return;

  ctx.save();
  // Cap pattern opacity at 25% per the design review — loud full-opacity
  // patterns make strips look cheap. Tonal backgrounds beat bright ones.
  const rawOpacity = overlay.opacity ?? 1;
  ctx.globalAlpha = Math.min(rawOpacity, 0.25);
  if (overlay.rotation) {
    const cx = ctx.canvas.width / 2;
    const cy = ctx.canvas.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate((overlay.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

export function drawLinearGradient({ ctx, canvasW, canvasH, overlay }: PatternCtx): void {
  const angle = ((overlay.angle ?? 90) * Math.PI) / 180;
  const cx = canvasW / 2;
  const cy = canvasH / 2;
  const len = Math.abs(canvasW * Math.cos(angle)) / 2 + Math.abs(canvasH * Math.sin(angle)) / 2;
  const dx = Math.cos(angle) * len;
  const dy = Math.sin(angle) * len;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  const stops = overlay.stops || [
    ["#FFFFFF", 0],
    ["#000000", 1],
  ];
  stops.forEach(([col, pos]) => grad.addColorStop(pos, col));
  ctx.save();
  ctx.globalAlpha = overlay.opacity ?? 1;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();
}

export function drawRadialGradient({ ctx, canvasW, canvasH, overlay }: PatternCtx): void {
  ctx.save();
  ctx.globalAlpha = overlay.opacity ?? 1;
  let grad: CanvasGradient;
  if (Array.isArray(overlay.at)) {
    // Asset-pack format: { at: [x,y], color, radius } — fade from color
    // at the center to fully transparent at the radius edge.
    const cx = overlay.at[0] * canvasW;
    const cy = overlay.at[1] * canvasH;
    const r = (overlay.radius ?? 0.4) * Math.hypot(canvasW, canvasH);
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, overlay.color || "#FFFFFF");
    grad.addColorStop(1, transparentVersion(overlay.color || "#FFFFFF"));
  } else {
    const cx = (overlay.cx ?? 0.5) * canvasW;
    const cy = (overlay.cy ?? 0.5) * canvasH;
    const r = (overlay.radius ?? 0.7) * Math.hypot(canvasW, canvasH) * 0.5;
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const stops = overlay.stops || [["#FFFFFF", 0], ["#000000", 1]];
    stops.forEach(([col, pos]) => grad.addColorStop(pos, col));
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();
}

// Convert a #RRGGBB hex color to the equivalent rgba(…,0) for the gradient
// outer stop so the radial fades to fully transparent rather than to a
// literal transparent pixel (which Chrome renders as transparent black,
// producing an unwanted dark fringe).
function transparentVersion(hex: string): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return "rgba(255,255,255,0)";
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r},${g},${b},0)`;
}

export const PATTERN_TILE_SIZES = TILE_SIZES;
