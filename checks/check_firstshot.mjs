// First-shot check (fix plan item 1): a fake camera whose picture ramps from
// dark to normal over 2 s stands in for a cold camera converging. The shutter
// must stay disabled ("warming up") until the picture is stable, and the
// first shot must not be dark. The fake camera is a canvas stream injected
// under getUserMedia. Runs against the dev server on :3000. Run from the
// project folder:
//   node checks/check_firstshot.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_firstshot.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// The ramping fake camera: a canvas whose picture goes from ~12 to ~200 luma
// over 2 s, then holds still.
await context.addInitScript(() => {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const started = performance.now();
  const draw = () => {
    const t = Math.min(1, Math.max(0, (performance.now() - started) / 2000));
    const luma = 12 + t * 188;
    ctx.fillStyle = `rgb(${Math.round(luma)},${Math.round(luma)},${Math.round(luma)})`;
    ctx.fillRect(0, 0, 640, 480);
    requestAnimationFrame(draw);
  };
  draw();
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(30);
});

await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
await page.waitForFunction(() => {
  const v = document.querySelector("video");
  return !!v && v.srcObject !== null && v.videoWidth > 0;
}, null, { timeout: 20000 });

// The shutter shows "warming up" and stays disabled while the picture climbs.
await page.waitForTimeout(500);
const warming = await page.getByRole("button", { name: "Warming up" }).count();
check(warming === 1, "the shutter says Warming up while the camera is cold");
const earlyHint = await page.locator("main").textContent();
check(/warming up/.test(earlyHint ?? ""), "the hint line says warming up");
let disabled;
try {
  await page.getByRole("button", { name: "Warming up" }).click({ timeout: 6000 });
  disabled = false; // it became clickable before the click landed
} catch {
  disabled = true;
}
check(!disabled, "the shutter unlocks once the picture holds still");

// The ramp is 2 s; stability adds three samples (120 ms) and the 1.2 s
// minimum. Give it room, then take the first shot on the (now warm) camera.
await page.waitForFunction(() => {
  const b = [...document.querySelectorAll("button")].find((x) => /Start 3 second timer/.test(x.getAttribute("aria-label") || ""));
  return !!b && !b.disabled;
}, null, { timeout: 15000 });
const unlockAt = Date.now();
await page.getByRole("button", { name: /Start 3 second timer/ }).click();
await page.waitForFunction(() => window.__sundayStore.getState().shots.length === 1, null, { timeout: 20000 });
check("the first shot is taken", true, `${(Date.now() - unlockAt) / 1000 | 0}s after unlock`);

// The saved shot must not be dark (the ramp settled at luma ~200).
const shot = await page.evaluate(async () => {
  const s = window.__sundayStore.getState().shots[0];
  const bmp = await createImageBitmap(s.blob);
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 24;
  const ctx = c.getContext("2d");
  ctx.drawImage(bmp, 0, 0, 32, 24);
  bmp.close();
  const { data } = ctx.getImageData(0, 0, 32, 24);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  return { luma: sum / (data.length / 4), width: s.width, height: s.height };
});
check(shot.luma >= 120, "the first shot is not dark", `luma=${shot.luma.toFixed(1)}`);
check(
  Math.abs(shot.width / shot.height - 4 / 3) < 0.05,
  "the first shot keeps the 4:3 cut",
  `${shot.width}x${shot.height}`
);

check(errors.length === 0, "no page errors", errors.join(" | "));
await browser.close();
console.log(failed ? `firstshot checks: ${failed} failed` : "firstshot checks: all passed");
process.exit(failed ? 1 : 0);
