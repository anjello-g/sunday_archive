// Orientation check (fix plan item 4): the capture pipeline is fed a known
// asymmetric frame (a canvas stream with a big "F") through the REAL
// captureFrame, once per quarter-turn, and the saved photo is compared pixel
// by pixel (downsampled — the output is JPEG) with an independently computed
// rotate → crop → mirror reference. A pipeline that mirrors before rotating,
// or crops before rotating, cannot match. rotationFor's mapping is asserted
// on its own. Runs against the dev server on :3000. Run from the project
// folder:
//   node checks/check_orientation.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_orientation.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// The capture module only loads with the booth page.
await page.goto(`${BASE}/capture`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__sundayCapture, null, { timeout: 20000 });

// 1. rotationFor: a portrait frame is upright; a landscape frame is left
//    alone in the natural orientation and turned by the screen's angle.
const rf = await page.evaluate(() => {
  const r = window.__sundayCapture.rotationFor;
  return {
    portrait: r(720, 1280, 90),
    landscape0: r(1280, 720, 0),
    landscape90: r(1280, 720, 90),
    landscape180: r(1920, 1080, 180),
    landscape270: r(1920, 1080, 270),
    oddAngle: r(1280, 720, 45),
  };
});
check(rf.portrait === 0, "a portrait frame needs no rotation", `${rf.portrait}`);
check(rf.landscape0 === 0, "a landscape frame in natural orientation is left alone", `${rf.landscape0}`);
check(rf.landscape90 === 90, "a landscape frame at screen angle 90 turns 90", `${rf.landscape90}`);
check(rf.landscape180 === 180, "angle 180 turns 180", `${rf.landscape180}`);
check(rf.landscape270 === 270, "angle 270 turns 270", `${rf.landscape270}`);
check(rf.oddAngle === 90, "odd angles round to the quarter turn", `${rf.oddAngle}`);

// 2. The full pipeline per rotation, mirrored (the booth default) — the
//    output must equal rotate → 4:3 crop → mirror of the raw frame.
async function runCase(rotation, mirror) {
  return await page.evaluate(
    async ([rot, mir]) => {
      const capture = window.__sundayCapture;

      // The raw frame: an asymmetric picture — a bright "F" on a gradient —
      // so a wrong rotation or a mirror on the wrong axis cannot pass.
      const raw = document.createElement("canvas");
      raw.width = 1280;
      raw.height = 720;
      const rctx = raw.getContext("2d");
      const grad = rctx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, "#202020");
      grad.addColorStop(1, "#d0d0d0");
      rctx.fillStyle = grad;
      rctx.fillRect(0, 0, 1280, 720);
      rctx.fillStyle = "#ffffff";
      rctx.font = "700 420px monospace";
      rctx.textAlign = "center";
      rctx.textBaseline = "middle";
      rctx.fillText("F", 640, 380);
      rctx.fillStyle = "#ff0000";
      rctx.fillRect(0, 0, 90, 90); // top-left marker of the RAW frame

      // Feed it to the real pipeline as a video.
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      const stream = raw.captureStream(30);
      video.srcObject = stream;
      await video.play();
      await new Promise((resolve) => {
        if (video.videoWidth > 0) resolve();
        else video.addEventListener("loadedmetadata", () => resolve(), { once: true });
      });
      await new Promise((r) => setTimeout(r, 250)); // let a frame land

      const blob = await capture.captureFrame(video, { rotation: rot, mirror: mir, ratio: 4 / 3 });
      const bmp = await createImageBitmap(blob);
      const out = { w: bmp.width, h: bmp.height };

      // The output as pixels (draw before the bitmap is closed).
      const outCanvas = document.createElement("canvas");
      outCanvas.width = out.w;
      outCanvas.height = out.h;
      outCanvas.getContext("2d").drawImage(bmp, 0, 0);
      bmp.close();

      // The reference: rotate the raw frame by `rot` clockwise, centre-crop
      // 4:3, mirror last — computed here, independently of the app.
      const uprightW = rot % 180 === 90 ? 720 : 1280;
      const uprightH = rot % 180 === 90 ? 1280 : 720;
      const rotated = document.createElement("canvas");
      rotated.width = uprightW;
      rotated.height = uprightH;
      const r2 = rotated.getContext("2d");
      r2.translate(uprightW / 2, uprightH / 2);
      r2.rotate((rot * Math.PI) / 180);
      r2.drawImage(raw, -640, -360);
      let sw = uprightW;
      let sh = Math.round(uprightW / (4 / 3));
      if (sh > uprightH) {
        sh = uprightH;
        sw = Math.round(uprightH * (4 / 3));
      }
      const ref = document.createElement("canvas");
      ref.width = out.w;
      ref.height = out.h;
      const r3 = ref.getContext("2d");
      if (mir) {
        r3.translate(out.w, 0);
        r3.scale(-1, 1);
      }
      r3.drawImage(rotated, (uprightW - sw) / 2, (uprightH - sh) / 2, sw, sh, 0, 0, out.w, out.h);

      // Compare downsampled averages (the output is JPEG).
      const small = (canvas) => {
        const c = document.createElement("canvas");
        c.width = 24;
        c.height = 18;
        const ctx = c.getContext("2d");
        ctx.drawImage(canvas, 0, 0, 24, 18);
        const { data } = ctx.getImageData(0, 0, 24, 18);
        const px = [];
        for (let i = 0; i < data.length; i += 4) px.push(data[i], data[i + 1], data[i + 2]);
        return px;
      };
      const a = small(outCanvas);
      const b = small(ref);
      let maxDiff = 0;
      for (let i = 0; i < a.length; i += 3) {
        maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      }
      stream.getTracks().forEach((t) => t.stop());
      return { w: out.w, h: out.h, maxDiff };
    },
    [rotation, mirror]
  );
}

for (const rotation of [0, 90, 180, 270]) {
  const res = await runCase(rotation, true);
  check(
    Math.abs(res.w / res.h - 4 / 3) < 0.05,
    `rotation ${rotation}°: the photo keeps the 4:3 cut`,
    `${res.w}x${res.h}`
  );
  check(res.maxDiff <= 28, `rotation ${rotation}°: the photo is rotate → crop → mirror (mirrored)`, `max channel diff ${res.maxDiff}`);
}

// Unmirrored once, for the order's own sake.
const res0 = await runCase(90, false);
check(res0.maxDiff <= 28, "rotation 90°: unmirrored matches the same order", `max channel diff ${res0.maxDiff}`);

check(errors.length === 0, "no page errors", errors.join(" | "));
await browser.close();
console.log(failed ? `orientation checks: ${failed} failed` : "orientation checks: all passed");
process.exit(failed ? 1 : 0);
