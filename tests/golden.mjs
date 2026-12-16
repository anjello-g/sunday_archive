// Golden-image renderer test (plan #7). Renders three strips through the real
// renderer (the Select preview uses renderToOffscreen) and compares the canvas
// pixels against tests/golden/*.png. Run with the dev server up:
//
//   npm run dev            # in another shell
//   node tests/golden.mjs              # compare
//   node tests/golden.mjs --update     # re-record after an intended change
//
// The renderer is deterministic (seeded paper grain, fixed sample photos,
// self-hosted fonts), so like-for-like pixels must match exactly; the
// threshold only absorbs PNG encoder noise.

import { chromium } from "playwright";
import { PNG } from "pngjs";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const GOLDEN_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "golden");
const UPDATE = process.argv.includes("--update");

const CASES = [
  { template: "plain-cream", layout: "4x1" },
  { template: "polaroid", layout: "4x1" },
  { template: "cherry-blossom", layout: "4x1" },
  // The v4 style pack's 22 (holiday + aesthetics): a baseline each, so the
  // seasonal looks are pinned like the rest of the catalog.
  { template: "candy-cane-booth", layout: "4x1" },
  { template: "winter-plaid", layout: "4x1" },
  { template: "snow-globe-night", layout: "4x1" },
  { template: "gingerbread-cafe", layout: "4x1" },
  { template: "mistletoe-sage", layout: "4x1" },
  { template: "coquette-christmas", layout: "4x1" },
  { template: "parol-night", layout: "4x1" },
  { template: "new-year-glitter", layout: "4x1" },
  { template: "harvest-gold", layout: "4x1" },
  { template: "autumn-plaid", layout: "4x1" },
  { template: "thankful-table", layout: "4x1" },
  { template: "cozy-cider", layout: "4x1" },
  { template: "frutiger-aqua", layout: "4x1" },
  { template: "purikura-pop", layout: "4x1" },
  { template: "matcha-latte", layout: "4x1" },
  { template: "grunge-xerox", layout: "4x1" },
  { template: "sunset-roll", layout: "4x1" },
  { template: "cottage-daisy", layout: "4x1" },
  { template: "dark-academia", layout: "4x1" },
  { template: "ballet-satin", layout: "4x1" },
  { template: "soda-fountain", layout: "4x1" },
  { template: "y2k-disco", layout: "4x1" },
];

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });

let failures = 0;

for (const { template, layout } of CASES) {
  await page.goto(`${BASE}/select`, { waitUntil: "networkidle" });
  await page.evaluate(([t, l]) => {
    const store = window.__sundayStore;
    store.setState({ templateId: t, layoutId: l, shapeId: "landscape", photos: [], elementOverrides: [] });
  }, [template, layout]);
  await page.waitForTimeout(1400);
  const canvas = page.locator(".print-strip canvas");
  if ((await canvas.count()) === 0) {
    console.error(`golden ${template}: no preview canvas found`);
    failures += 1;
    continue;
  }
  const shot = await canvas.first().screenshot();
  const file = path.join(GOLDEN_DIR, `${template}.png`);
  if (UPDATE || !fs.existsSync(file)) {
    fs.mkdirSync(GOLDEN_DIR, { recursive: true });
    fs.writeFileSync(file, shot);
    console.log(`golden ${template}: recorded (${shot.length} bytes)`);
    continue;
  }
  const golden = PNG.sync.read(fs.readFileSync(file));
  const current = PNG.sync.read(shot);
  if (golden.width !== current.width || golden.height !== current.height) {
    console.error(`golden ${template}: size changed ${golden.width}x${golden.height} -> ${current.width}x${current.height}`);
    failures += 1;
    continue;
  }
  let diff = 0;
  const tolerance = 6;
  for (let i = 0; i < current.data.length; i += 4) {
    if (
      Math.abs(current.data[i] - golden.data[i]) > tolerance ||
      Math.abs(current.data[i + 1] - golden.data[i + 1]) > tolerance ||
      Math.abs(current.data[i + 2] - golden.data[i + 2]) > tolerance ||
      Math.abs(current.data[i + 3] - golden.data[i + 3]) > tolerance
    ) {
      diff += 1;
    }
  }
  const total = (current.width * current.height);
  const share = diff / total;
  if (share > 0.002) {
    console.error(`golden ${template}: ${diff}/${total} pixels differ (${(share * 100).toFixed(2)}%)`);
    failures += 1;
  } else {
    console.log(`golden ${template}: ok (${diff} pixels differ)`);
  }
}

await browser.close();
if (failures > 0) {
  console.error(`golden: ${failures} case(s) failed`);
  process.exit(1);
}
console.log("golden: all cases match");
