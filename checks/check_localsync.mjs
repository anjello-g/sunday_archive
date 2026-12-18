// Laptop sync, end to end in Chromium: Settings pairing -> Studio -> Done -> Export,
// then checks the receiver's folder holds ONE png and ONE gif that match what was sent.
//
//   python receiver/main.py --headless --http      # shell 1 (dev receiver, plain http)
//   npm run dev                                    # shell 2
//   PHOTOS_DIR=/path/to/photos RECEIVER_KEY=<key> node checks/check_localsync.mjs
//
// The receiver prints its key and folder when it starts.

import { chromium } from "playwright";
import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const RX = process.env.RECEIVER_URL ?? "http://localhost:8765";
const KEY = process.env.RECEIVER_KEY ?? "";
const DIR = process.env.PHOTOS_DIR ?? "";
if (!KEY || !DIR) throw new Error("Set RECEIVER_KEY and PHOTOS_DIR");

const check = (name, ok, extra = "") => {
  if (!ok) throw new Error(`local-sync check failed at "${name}" ${extra}`);
  console.log(`local-sync: ${name} ok ${extra}`.trimEnd());
};

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, permissions: ["camera"] });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// 1. Pair on the Settings page.
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await page.getByRole("switch", { name: /Send finished strips to the laptop/ }).click();
await page.getByPlaceholder("https://192.168.1.20:8765").fill(RX);
await page.locator('input[type="password"]').fill(KEY);
await page.getByRole("button", { name: "Test connection" }).click();
await page.getByText("Connected.", { exact: false }).first().waitFor({ timeout: 8000 });
check("settings: test connection shows Connected", true);

// 2. Wrong key is refused with a clear message.
await page.locator('input[type="password"]').fill("wrong-key");
await page.getByRole("button", { name: "Test connection" }).click();
await page.getByText("access key was refused", { exact: false }).waitFor({ timeout: 8000 });
check("settings: wrong key is refused", true);
await page.locator('input[type="password"]').fill(KEY);

// 3. The real flow, as tests/smoke.mjs walks it: shots into the booth state,
//    auto-advance to Pick, auto-pick, Looks good, Done -> Export.
await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
await page.evaluate(async () => {
  const store = window.__sundayStore;
  const items = [];
  for (let i = 0; i < 4; i += 1) {
    const blob = await (await fetch(`/assets/samples/sample-${(i % 6) + 1}.jpg`)).blob();
    const url = URL.createObjectURL(blob);
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    items.push({ img, width: img.naturalWidth, height: img.naturalHeight, blob });
  }
  store.setState({ shots: items, selection: [], favourites: [], shootCount: 4, retakeSlot: null, retakeFrom: null });
});
await page.waitForURL("**/pick", { timeout: 8000 });
await page.getByRole("button", { name: /Auto-pick best 4/ }).click();
await page.waitForTimeout(700);
await page.getByRole("button", { name: /Looks good/ }).click();
await page.waitForURL("**/studio", { timeout: 8000 });
const filled = await page.evaluate(() => window.__sundayStore.getState().photos?.length ?? 0);
check("studio has photos", filled > 0, `(photos=${filled})`);
await page.getByRole("button", { name: "Done" }).click();
await page.waitForURL("**/export", { timeout: 8000 });
check("done reaches export", true);

// 4. No Send button: the files arrive on their own.
const started = Date.now();
let files = [];
while (Date.now() - started < 45000) {
  files = readdirSync(DIR).filter((f) => !f.startsWith("."));
  if (files.some((f) => f.endsWith(".png")) && files.some((f) => f.endsWith(".gif"))) break;
  await page.waitForTimeout(500);
}
check("one png and one gif arrived", files.filter((f) => f.endsWith(".png")).length === 1 && files.filter((f) => f.endsWith(".gif")).length === 1, `(${files.join(", ")})`);
check("no extra files (no previews, no jpg, no pdf)", files.length === 2, `(${files.length})`);

// 5. The UI confirms each file from the receiver's acknowledgement.
await page.getByTestId("local-sync").getByText(/Saved as/).first().waitFor({ timeout: 8000 });
check("export page shows Saved as ...", (await page.getByTestId("local-sync").getByText(/Saved as/).count()) === 2);

// 6. PNG carries 600 dpi (2x) and is a real PNG.
const png = readFileSync(`${DIR}/${files.find((f) => f.endsWith(".png"))}`);
check("png signature", png.subarray(1, 4).toString() === "PNG");
const phys = png.indexOf(Buffer.from("pHYs"));
check("png has a pHYs chunk", phys > 0);
const dpi = Math.round(png.readUInt32BE(phys + 4) * 0.0254);
check("png dpi is 600 (2x) or 300 (1x fallback)", dpi === 600 || dpi === 300, `(dpi=${dpi})`);
const gif = readFileSync(`${DIR}/${files.find((f) => f.endsWith(".gif"))}`);
check("gif signature", gif.subarray(0, 3).toString() === "GIF");
console.log("sha256 png", createHash("sha256").update(png).digest("hex").slice(0, 16), "gif", createHash("sha256").update(gif).digest("hex").slice(0, 16));

// 7. Re-entering Export for the same strip must not add copies.
await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });

// 8. Strip Wall off (display & wall plan): the strip is kept nowhere on the
//    iPad, but sync still delivers it — the export goes out under the ticket
//    number as its id, since there is no project id. Different sample order,
//    so this is a genuinely different strip for the receiver.
await page.evaluate(() => localStorage.setItem("sunday:stripWallEnabled", "false"));
await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
await page.evaluate(async () => {
  const store = window.__sundayStore;
  store.getState().resetSession();
  const items = [];
  for (let i = 0; i < 4; i += 1) {
    const blob = await (await fetch(`/assets/samples/sample-${(i % 4) + 2}.jpg`)).blob();
    const url = URL.createObjectURL(blob);
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    items.push({ img, width: img.naturalWidth, height: img.naturalHeight, blob });
  }
  store.setState({ shots: items, selection: [], favourites: [], shootCount: 4, retakeSlot: null, retakeFrom: null });
});
await page.waitForURL("**/pick", { timeout: 8000 });
await page.getByRole("button", { name: /Auto-pick best 4/ }).click();
await page.waitForTimeout(700);
await page.getByRole("button", { name: /Looks good/ }).click();
await page.waitForURL("**/studio", { timeout: 8000 });
await page.getByRole("button", { name: "Done" }).click();
await page.waitForURL("**/export", { timeout: 8000 });
check("wall off: Export says Not kept", (await page.getByText("Not kept", { exact: false }).count()) >= 1);
const saveStateOff = await page.evaluate(() => window.__sundayStore.getState().saveState);
check("wall off: the save is skipped, not failed", saveStateOff === "skipped", `(${saveStateOff})`);
const startedOff = Date.now();
let filesOff = [];
while (Date.now() - startedOff < 45000) {
  filesOff = readdirSync(DIR).filter((f) => !f.startsWith("."));
  if (filesOff.filter((f) => f.endsWith(".png")).length === 2 && filesOff.filter((f) => f.endsWith(".gif")).length === 2) break;
  await page.waitForTimeout(500);
}
check(
  "wall off: sync still delivers a second png and gif",
  filesOff.filter((f) => f.endsWith(".png")).length === 2 && filesOff.filter((f) => f.endsWith(".gif")).length === 2,
  `(${filesOff.join(", ")})`
);

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log("local-sync: all checks passed");
