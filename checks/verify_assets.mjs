// Asset checks (v3 + v4): every sticker in the manifest decodes and paints
// legibly at the picker's 40px and at 120px; every v4 template's
// text/frills/stickers visibly appear in its render (an asset that fails to
// load is silently skipped by the renderer, so "renders without throwing" is
// not enough); and the manifest matches what is on disk both ways.
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
if (!existsSync("package.json")) {
  console.error("Run from the project folder");
  process.exit(2);
}
const { chromium } = createRequire(path.resolve("package.json"))("playwright");

const BASE = "http://localhost:3000";
const V4_IDS = [
  "candy-cane-booth", "winter-plaid", "snow-globe-night", "gingerbread-cafe", "mistletoe-sage",
  "coquette-christmas", "parol-night", "new-year-glitter", "harvest-gold", "autumn-plaid",
  "thankful-table", "cozy-cider", "frutiger-aqua", "purikura-pop", "matcha-latte", "grunge-xerox",
  "sunset-roll", "cottage-daisy", "dark-academia", "ballet-satin", "soda-fountain", "y2k-disco",
];
const manifest = JSON.parse(readFileSync("src/data/stickers/stickers.manifest.json", "utf8"));
const manifestPaths = manifest.categories.flatMap((c) => c.stickers.map((s) => s.path));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
await page.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

// 1. The manifest is complete both ways and matches the catalog totals.
{
  check(manifestPaths.length === 58, "manifest lists 58 sticker entries", `${manifestPaths.length}`);
  check(
    JSON.stringify(manifest.categories.map((c) => [c.id, c.stickers.length])) ===
      JSON.stringify([["basics", 14], ["cute", 8], ["christmas", 14], ["thanksgiving", 9],
      ["valentine", 5], ["lunar-new-year", 4], ["halloween", 4]]),
    "categories are Basics 14, Cute 8, Christmas 14, Thanksgiving 9, Valentine 5, Lunar New Year 4, Halloween 4"
  );
  const diskFiles = readdirSync("public/assets/stickers")
    .filter((f) => f.endsWith(".svg"))
    .map((f) => `stickers/${f}`);
  check(diskFiles.length === 52, "52 sticker SVGs on disk", `${diskFiles.length}`);
  const inManifest = new Set(manifestPaths);
  const onDiskSet = new Set(diskFiles);
  const missingOnDisk = manifestPaths.filter((p) => !onDiskSet.has(p));
  const missingInManifest = diskFiles.filter((p) => !inManifest.has(p));
  check(missingOnDisk.length === 0, "every manifest sticker exists on disk", missingOnDisk.join(","));
  check(missingInManifest.length === 0, "every disk sticker is in the manifest", missingInManifest.join(","));
}

// 2. Every sticker decodes and paints at the picker size (40px) and at 120px.
{
  const results = await page.evaluate(async (paths) => {
    const out = [];
    for (const p of paths) {
      const img = window.__loadAssetImage(p);
      await window.__awaitImage(img);
      for (const size of [40, 120]) {
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, size, size);
        const d = ctx.getImageData(0, 0, size, size).data;
        let opaque = 0;
        let sum = 0;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] > 100) {
            opaque += 1;
            sum += (d[i - 3] + d[i - 2] + d[i - 1]) / 3;
          }
        }
        out.push({ p, size, loaded: img.complete && img.naturalWidth > 0, share: opaque / (size * size) });
      }
    }
    return out;
  }, manifestPaths);
  const weak = results.filter((r) => !r.loaded || r.share < 0.015);
  check(
    weak.length === 0,
    "all 45 stickers decode and paint at 40px and 120px",
    weak.length
      ? `weak: ${weak.map((w) => `${w.p}@${w.size}=${(w.share * 100).toFixed(1)}%`).join(", ")}`
      : `min opaque ${(Math.min(...results.map((r) => r.share)) * 100).toFixed(1)}%`
  );
}

// 3. Each v4 template: stickers/frills/text visibly change the render, and
//    the sticker's own corner differs from the background-only render.
for (const id of V4_IDS) {
  const res = await page.evaluate(async ([tid]) => {
    const t = window.__sundayTemplates.find((x) => x.id === tid);
    const stripped = { ...t, elements: [] };
    // Preload the template's own assets first: the renderer skips a sticker
    // whose image has not decoded yet.
    const assets = Array.from(new Set([...t.elements].filter((el) => el.type === "sticker" || el.type === "frill").map((el) => el.asset)));
    await Promise.all(assets.map((p) => window.__awaitImage(window.__loadAssetImage(p))));
    const render = (tpl) => {
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 1800;
      const ctx = canvas.getContext("2d");
      window.__renderStrip(ctx, { template: tpl, layoutId: "4x1", shapeId: "landscape", photos: [], elementsOverride: [], drawBackground: true });
      return ctx.getImageData(0, 0, 600, 1800).data;
    };
    const full = render(t);
    const bare = render(stripped);
    const anchors = t.elements.filter((el) => el.type === "sticker" && el.anchor).map((el) => el.anchor);
    const boxFor = (a) => {
      const m = 36, w = 110, h = 110;
      const x0 = a.includes("l") ? m : 600 - m - w;
      const y0 = a.includes("t") ? m : 1800 - m - h;
      return { x0, y0, x1: x0 + w, y1: y0 + h };
    };
    let cornerDiff = 0;
    let cornersChecked = 0;
    for (const a of anchors) {
      const b = boxFor(a);
      let sum = 0;
      let n = 0;
      for (let y = b.y0; y < b.y1; y += 4) {
        for (let x = b.x0; x < b.x1; x += 4) {
          const i = (y * 600 + x) * 4;
          sum += Math.abs(full[i] - bare[i]) + Math.abs(full[i + 1] - bare[i + 1]) + Math.abs(full[i + 2] - bare[i + 2]);
          n += 1;
        }
      }
      if (n > 0) {
        cornerDiff += sum / n;
        cornersChecked += 1;
      }
    }
    let total = 0;
    for (let i = 0; i < full.length; i += 40) total += Math.abs(full[i] - bare[i]);
    return { cornerDiff: cornersChecked ? cornerDiff / cornersChecked : 0, totalDiff: total / (full.length / 40), hasStickers: anchors.length > 0 };
  }, [id]);
  // A pale design (white lace on cream) paints lightly, so the bar is low;
  // a template whose elements fail to paint lands near zero.
  check(res.totalDiff > 0.3, `${id}: elements (text/frills/stickers) paint`, `mean diff vs bare ${res.totalDiff.toFixed(2)}`);
  if (res.hasStickers) {
    check(res.cornerDiff > 4, `${id}: stickers paint in their corners`, `corner diff ${res.cornerDiff.toFixed(2)}`);
  }
}

await browser.close();
console.log(failed ? `asset checks: ${failed} failed` : "asset checks: all passed");
process.exit(failed ? 1 : 0);
