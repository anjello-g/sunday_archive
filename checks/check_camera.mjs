// Camera check (Phase 1, A3): 720p/24 preview, the settings line in the
// console, a shot from the shutter, the camera stopping when the page is
// hidden and restarting on return, and the stream kept warm across booth
// visits (one permission ask per visit). Runs against the dev server on :3000
// with Chromium's fake camera.
// Playwright resolves from the folder this is run from (the project), so
// the script can live anywhere inside it. Run it from the project folder:
//   node checks/check_camera.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_camera.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["camera"] });
const page = await context.newPage();
const lines = [];
page.on("console", (m) => lines.push(m.text()));
// Every stream the page opens, so the end of the test can tell that none was
// left running.
await context.addInitScript(() => {
  window.__streams = [];
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    const stream = await gum(constraints);
    window.__streams.push(stream);
    return stream;
  };
});

await page.goto(`${BASE}/capture`);
await page.waitForFunction(() => {
  const v = document.querySelector("video");
  return !!v && v.srcObject !== null && v.videoWidth > 0;
}, null, { timeout: 20000 });

const settings = await page.evaluate(() => {
  const v = document.querySelector("video");
  const t = v.srcObject.getVideoTracks()[0];
  const s = t.getSettings();
  return { width: s.width, height: s.height, frameRate: s.frameRate, ready: t.readyState, hasImageCapture: typeof window.ImageCapture === "function" };
});
// The fake camera has no frame-rate limit, so the browser may give 30 fps
// (the max asked for); the size is what the phone's camera will hold to.
check(settings.width === 1280 && settings.height === 720, "preview is 1280x720", `${settings.width}x${settings.height}`);
check(typeof settings.frameRate === "number" && settings.frameRate <= 30, "preview frame rate is at most 30", `${settings.frameRate} fps`);
check(lines.some((l) => l.includes("[Sunday Archive] camera: 1280x720")), "settings line logged", lines.filter((l) => l.includes("camera:")).join(" | ") || "none");

// A shot from the shutter, with the default 3 s timer. Chromium here has no
// ImageCapture, so this is the frame-grab path: the track is raised to 1080p
// for the shot and the preview returns to 720p afterwards. During the wait a
// pose chip suggests something to do with your hands.
await page.evaluate(() => window.__sundayStore.setState({ shots: [] }));
const shutter = page.locator("button.press-and-hold").first();
await shutter.waitFor({ timeout: 10000 });
await shutter.click();
const poseChip = page.getByTestId("pose-chip");
await poseChip.waitFor({ timeout: 5000 });
const poseText = (await poseChip.textContent()) || "";
check(/^try a /.test(poseText), "pose chip shows during the countdown", poseText);
await page.waitForFunction(() => window.__sundayStore.getState().shots.length === 1, null, { timeout: 20000 });
check((await page.getByTestId("pose-chip").count()) === 0, "pose chip leaves with the countdown");
await page.waitForFunction(() => window.__sundayStore.getState().shots.length === 1, null, { timeout: 20000 });
const shot = await page.evaluate(() => {
  const s = window.__sundayStore.getState().shots[0];
  return { width: s.width, height: s.height, type: s.blob.type, size: s.blob.size };
});
check(shot.width > 0 && Math.abs(shot.width / shot.height - 4 / 3) < 0.05, "shot saved at the 4:3 cut", `${shot.width}x${shot.height}`);
check(shot.type === "image/jpeg" && shot.size > 0, "shot is a JPEG", `${shot.type}, ${shot.size} bytes`);
const settled = await page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 1200));
  const s = document.querySelector("video").srcObject.getVideoTracks()[0].getSettings();
  return { width: s.width, height: s.height };
});
check(settled.width === 1280 && settled.height === 720, "preview back to 720p after the shot", `${settled.width}x${settled.height}`);

// Hidden: tracks end. Visible: the camera starts again on the same device.
const ended = await page.evaluate(async () => {
  const v = document.querySelector("video");
  const before = v.srcObject?.getVideoTracks()[0];
  let endedFlag = false;
  before?.addEventListener("ended", () => { endedFlag = true; });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
  await new Promise((r) => setTimeout(r, 400));
  const stopped = before ? before.readyState === "ended" : null;
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  document.dispatchEvent(new Event("visibilitychange"));
  return { stopped, endedFlag };
});
check(ended.stopped === true, "track ended when the page was hidden");
await page.waitForFunction(() => {
  const v = document.querySelector("video");
  const t = v?.srcObject?.getVideoTracks?.()[0];
  return !!t && t.readyState === "live" && v.videoWidth > 0;
}, null, { timeout: 20000 });
const after = await page.evaluate(() => {
  const v = document.querySelector("video");
  const s = v.srcObject.getVideoTracks()[0].getSettings();
  return { width: s.width, height: s.height };
});
check(after.width === 1280 && after.height === 720, "camera restarted at 720p on return", `${after.width}x${after.height}`);
check(lines.filter((l) => l.includes("[Sunday Archive] camera:")).length >= 2, "settings logged again after the restart");

// Leaving the booth in the app (a client-side move to Pick, as after the last
// shot) unmounts the camera hook. The stream is kept warm at app level —
// Safari would ask for the camera again on every return otherwise — and a
// return to the booth re-attaches it without a second getUserMedia call.
// Every stream the page ever opened is recorded by the init script.
await page.evaluate(() => window.__sundayStore.setState({ shots: [] }));
await page.getByRole("button", { name: "1 shot" }).click();
await page.locator("button.press-and-hold").click();
await page.waitForURL("**/pick", { timeout: 20000 });
await page.waitForTimeout(500);
const pickCameras = await page.evaluate(() => document.querySelectorAll("video").length);
check(pickCameras === 0, "no camera element on the Pick page", `${pickCameras} video elements`);
const kept = await page.evaluate(() =>
  window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length
);
check(kept === 1, "camera kept warm after leaving the booth", `${await page.evaluate(() => window.__streams.length)} streams opened, ${kept} live`);
// Back to the booth (as a retake from Pick would): the same stream comes
// back, and the camera is never asked for again (development's double mount
// aside, the count must not grow on the return).
const asksBefore = await page.evaluate(() => window.__streams.length);
await page.goBack();
await page.waitForFunction(() => {
  const v = document.querySelector("video");
  const t = v?.srcObject?.getVideoTracks?.()[0];
  return !!t && t.readyState === "live" && v.videoWidth > 0;
}, null, { timeout: 20000 });
const asks = await page.evaluate(() => window.__streams.length);
check(asks === asksBefore, "no second permission ask on return to the booth", `${asksBefore} → ${asks} getUserMedia calls`);

// The shooting settings sheet on a phone: it is taller than the screen, so
// its head (with the Close X) has to stay pinned and the body scroll under it.
await page.getByRole("button", { name: "Shooting settings" }).click();
await page.waitForTimeout(400);
const sheet = await page.evaluate(() => {
  const head = document.querySelector(".sheet-head");
  const body = document.querySelector(".sheet-body");
  const x = head.querySelector("button");
  const r = x.getBoundingClientRect();
  return {
    xVisible: r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth,
    bodyScrolls: body.scrollHeight > body.clientHeight,
  };
});
check(sheet.xVisible, "settings sheet: the X stays on screen on a phone");
check(sheet.bodyScrolls, "settings sheet: body scrolls when taller than the screen");
await page.locator(".sheet-head button").click();

await browser.close();
console.log(failed ? `camera checks: ${failed} failed` : "camera checks: all passed");
process.exit(failed ? 1 : 0);
