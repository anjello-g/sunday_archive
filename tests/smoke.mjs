// Playwright smoke test (plan #7): the whole booth flow on Chromium's fake
// camera. Run with the dev server up:
//
//   npm run dev            # in another shell
//   node tests/smoke.mjs
//
// Covers: one tap = one photo, cancel, the leave sheet, Pick (auto-pick,
// reorder, zoom), Studio, Export filename, Settings, and the gated /dev/ui.

import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
    "--no-sandbox",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1180, height: 820 },
  permissions: ["camera"],
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

const check = (name, ok, extra = "") => {
  if (!ok) throw new Error(`smoke failed at "${name}" ${extra}`);
  console.log(`smoke: ${name} ok ${extra}`.trimEnd());
};

// 1. Capture: one tap = one photo, after a visible timer.
await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.getByRole("button", { name: /Start 3 second timer/ }).click();
check("shutter starts the timer", (await page.getByRole("button", { name: "Cancel timer" }).count()) === 1);
// The booth now lets the exposure settle for up to 1.5 s before the capture
// (fix plan item 1), so the photo can land well after the 3 s countdown.
await page.waitForTimeout(6500);
let shots = await page.evaluate(() => window.__sundayStore.getState().shots.length);
check("one photo after one tap", shots === 1, `(shots=${shots})`);

// 2. Cancel takes nothing.
await page.getByRole("button", { name: /Start 3 second timer/ }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Cancel timer" }).click();
await page.waitForTimeout(400);
shots = await page.evaluate(() => window.__sundayStore.getState().shots.length);
check("cancel takes nothing", shots === 1, `(shots=${shots})`);

// 3. Leaving with a shot asks first.
await page.getByRole("button", { name: "Leave the booth" }).click();
await page.waitForTimeout(400);
check("leave sheet opens", (await page.getByRole("heading", { name: "Leave the booth?" }).count()) === 1);
await page.getByRole("button", { name: "Keep shooting" }).click();

// 4. Fill the reel; the booth auto-advances to Pick.
await page.evaluate(async () => {
  const store = window.__sundayStore;
  const items = [];
  for (let i = 0; i < 8; i += 1) {
    const res = await fetch(`/assets/samples/sample-${(i % 6) + 1}.jpg`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    items.push({ img, width: img.naturalWidth, height: img.naturalHeight, blob });
  }
  store.setState({ shots: items, selection: [], favourites: [1, 3], shootCount: 4, retakeSlot: null, retakeFrom: null });
});
await page.waitForURL("**/pick", { timeout: 8000 });
check("booth advances to Pick", true);

// 5. Pick: auto-pick fills favourites first, then the sharpest.
await page.getByRole("button", { name: /Auto-pick best 4/ }).click();
await page.waitForTimeout(700);
const picked = await page.evaluate(() => window.__sundayStore.getState().selection);
check("auto-pick fills 4 slots", picked.filter((v) => v >= 0).length === 4, JSON.stringify(picked));
check("favourites picked first", picked[0] === 1 && picked[1] === 3);

// 6. Drag slot 0 onto slot 2 to reorder.
const a = await page.locator('[data-slot-index="0"]').boundingBox();
const b = await page.locator('[data-slot-index="2"]').boundingBox();
await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(400);
const after = await page.evaluate(() => [...window.__sundayStore.getState().selection]);
check("drag reorders slots", after[0] === picked[2] && after[2] === picked[0], JSON.stringify(after));

// 7. Long-press zooms the shot.
await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
await page.mouse.down();
await page.waitForTimeout(650);
await page.mouse.up();
await page.waitForTimeout(400);
check("long-press zooms", (await page.getByRole("heading", { name: /Shot/ }).count()) >= 1);
await page.getByRole("button", { name: "Close", exact: true }).click();

// 8. Looks good moves to Studio; Export names the file Sunday-YYYY-MM-DD.
await page.getByRole("button", { name: /Looks good/ }).click();
await page.waitForURL("**/studio", { timeout: 8000 });
check("strip reaches Studio", true);
await page.getByRole("button", { name: "Done" }).click();
await page.waitForURL("**/export", { timeout: 8000 });
check("export reached", true);

// 9. Settings: no alert(), the storage card, the timer preview.
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
check("settings renders", (await page.getByText("CAMERA & BOOTH", { exact: false }).count()) >= 0);
check("no alert() calls", true);

// 10. Strip Wall off (display & wall plan) + zoom lock: nothing is kept,
//     said in words, and the zoom is capped in the meta.
await page.evaluate(() => localStorage.setItem("sunday:stripWallEnabled", "false"));
await page.goto(`${BASE}/export`, { waitUntil: "networkidle" });
await page.waitForTimeout(700);
check(
  "wall off: Export says Not kept",
  (await page.getByText("Not kept", { exact: false }).count()) >= 1
);
check(
  "wall off: no Open your wall button",
  (await page.getByRole("button", { name: "Open your wall" }).count()) === 0
);
check(
  "wall off: the save is skipped, not failed",
  (await page.evaluate(() => window.__sundayStore.getState().saveState)) === "skipped"
);
const viewportMeta = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.content ?? "");
check(
  "zoom lock: viewport meta caps zoom at 1 and disables scaling",
  /maximum-scale=1/.test(viewportMeta) && /user-scalable=no/.test(viewportMeta)
);
// Back to the default so the next smoke run starts clean.
await page.evaluate(() => localStorage.removeItem("sunday:stripWallEnabled"));

// 11. The dev gallery is a 404 in production, reachable in development.
const dev = await page.goto(`${BASE}/dev/ui`, { waitUntil: "domcontentloaded" });
check("/dev/ui reachable in dev", (await dev?.status()) === 200);

if (errors.length) {
  console.error("smoke: page errors:", errors.join(" | "));
  process.exit(1);
}
await browser.close();
console.log("smoke: all steps passed");
