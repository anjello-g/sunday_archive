#!/usr/bin/env node
// Generate the portrait (3:4) and square (1:1) layout entries of
// layouts.v2.json. The landscape (4:3) entries are hand-tuned data and are
// kept byte-identical; this script only APPENDS the new shapes (and the
// canvases they need), then writes the same file to src/ and public/.
//
// Design rules (from the file's own note):
//   - photos keep their ratio and a fixed size: the photo WIDTH follows the
//     landscape entry of the same layout (528 on a 600-wide strip, 540 per
//     column on a 1200-wide sheet, 1056 for the single big cut);
//   - a canvas that cannot hold the taller cuts GROWS (like "strip-4x2" did
//     for the 8-cut landscape strip) — the strip keeps its photo-booth width;
//   - spare height becomes header/footer zones (40% above, 60% below).

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SRC = path.join(ROOT, "src/data/layouts/layouts.v2.json");
const PUBLIC = path.join(ROOT, "public/assets/layouts/layouts.v2.json");

const file = JSON.parse(fs.readFileSync(SRC, "utf8"));

// (cols, rows) per layout id — mirrors LAYOUT_META in src/lib/layouts.ts.
const LAYOUTS = {
  "1x1": { cols: 1, rows: 1, base: "print-4x6" },
  "2x1": { cols: 1, rows: 2, base: "strip-2x6" },
  "3x1": { cols: 1, rows: 3, base: "strip-2x6" },
  "4x1": { cols: 1, rows: 4, base: "strip-2x6" },
  "2x2": { cols: 2, rows: 2, base: "print-4x6" },
  "2x3": { cols: 2, rows: 3, base: "print-4x6" },
  "4x2": { cols: 2, rows: 4, base: "strip-4x2" },
};

// ratio [rw, rh] per shape.
const SHAPES = {
  portrait: [3, 4],
  square: [1, 1],
};

const GAP = 24;
const MIN_HEADER = 72;
const MIN_FOOTER = 156;

// Reuse an existing canvas when the dimensions match, else name a new one.
function canvasId(w, h) {
  for (const [id, c] of Object.entries(file.canvases)) {
    if (c.w === w && c.h === h) return id;
  }
  return `strip-${w}x${h}`;
}

function entryFor(layoutId, shape) {
  const meta = LAYOUTS[layoutId];
  const [rw, rh] = SHAPES[shape];
  const base = file.canvases[meta.base];
  const W = base.w;
  const isSheet = W >= 1000;
  const single = layoutId === "1x1";
  const margin = isSheet ? 48 : 36; // page margin (bands use the same inset)
  const slotMargin = single ? 72 : margin; // the one big cut sits wider inset
  const bandX = isSheet ? 48 : 36;

  // Photo size: the width the landscape entry gives this layout, then the
  // height from the shape's ratio.
  const availW = W - 2 * slotMargin;
  const sw = Math.floor((availW - (meta.cols - 1) * GAP) / meta.cols);
  const sh = Math.round((sw * rh) / rw);

  // How tall the strip must be to hold the rows plus the text bands.
  const firstYMin = margin + MIN_HEADER;
  const needed =
    firstYMin + meta.rows * sh + (meta.rows - 1) * GAP + 24 + MIN_FOOTER + margin;
  const H = Math.max(base.h, needed);
  const spare = H - needed;

  // Spare height goes to the bands: a little above, more below.
  const firstY = firstYMin + Math.round(spare * 0.4);
  const gridW = meta.cols * sw + (meta.cols - 1) * GAP;
  const x0 = Math.round((W - gridW) / 2);

  const slots = [];
  for (let r = 0; r < meta.rows; r += 1) {
    for (let c = 0; c < meta.cols; c += 1) {
      slots.push({ x: x0 + c * (sw + GAP), y: firstY + r * (sh + GAP), w: sw, h: sh });
    }
  }
  const lastBottom = slots[slots.length - 1].y + sh;
  const headerH = Math.max(firstY - margin - 24, 48);
  const footerH = Math.max(H - margin - lastBottom - 24, MIN_FOOTER);
  return {
    W,
    H,
    entry: {
      canvas: canvasId(W, H),
      gap: GAP,
      slots,
      header: { x: bandX, y: margin, w: W - 2 * bandX, h: headerH },
      footer: { x: bandX, y: lastBottom + 24, w: W - 2 * bandX, h: footerH },
    },
  };
}

let added = 0;
for (const shape of Object.keys(SHAPES)) {
  for (const layoutId of Object.keys(LAYOUTS)) {
    const key = `${layoutId}:${shape}`;
    if (file.layouts[key]) continue; // keep any hand-tuned entry
    const { W, H, entry } = entryFor(layoutId, shape);
    const id = canvasId(W, H); // registers nothing, just resolves the id
    if (!Object.values(file.canvases).some((c) => c.w === W && c.h === H)) {
      file.canvases[id] = { w: W, h: H };
    }
    file.layouts[key] = entry;
    added += 1;
  }
}

file.note =
  "Rule: photos keep their ratio and a fixed size. Fewer cuts never spread out; spare height becomes header/footer zones. Landscape (4:3) entries are hand-tuned; portrait (3:4) and square (1:1) entries are generated (scripts/gen-layouts-v2.mjs) with the same rule: the photo width follows the landscape entry and the canvas grows when the taller cuts need it.";

const out = JSON.stringify(file, null, 2) + "\n";
fs.writeFileSync(SRC, out);
fs.writeFileSync(PUBLIC, out);
console.log(
  `layouts.v2.json: ${added} entries added, ${Object.keys(file.canvases).length} canvases, ${Object.keys(file.layouts).length} layouts`
);
