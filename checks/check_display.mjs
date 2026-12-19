// Display check (display & wall plan, part 1): full screen and the zoom lock.
//   viewport meta says maximum-scale=1 / user-scalable=no
//   the Full screen button on Home enters and leaves full screen
//   "Full screen" on in Settings → Start the booth enters full screen
//   zoom lock on: iOS gesture events, 2-finger touchmove, Ctrl+wheel and
//     Ctrl/Cmd +/-/0 are all cancelled — but NOT inside the Studio canvas
//   zoom lock off in Settings → none of it is cancelled
//   text inputs never go below 16px (iOS focus zoom)
//   manifest: display_override ["fullscreen", "standalone"]
// Runs against the dev server on :3000. Run from the project folder:
//   node checks/check_display.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_display.mjs");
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

// Tap one row's chip on /settings (same technique as check_settings).
async function tapChip(rowTitle, chipLabel) {
  await page.evaluate(
    ([title, label]) => {
      const rowList = [...document.querySelectorAll("div")].filter((d) =>
        String(d.className).includes("justify-between")
      );
      // Match the row by its TITLE (the first <p>), not by textContent: a
      // hint can mention another row's name.
      const row = rowList.find((r) => (r.querySelector("p")?.textContent || "") === title);
      const chip = [...row.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
      chip.click();
    },
    [rowTitle, chipLabel]
  );
}

// 1. The viewport meta: the declarative half of the zoom lock.
await page.goto(`${BASE}`, { waitUntil: "networkidle" });
const meta = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.content ?? "");
check(/maximum-scale=1/.test(meta), "viewport meta caps zoom at 1", meta);
check(/user-scalable=no/.test(meta), "viewport meta turns off user scaling", meta);

// 2. The Full screen button on Home enters and leaves full screen.
const fsButton = page.getByRole("button", { name: "Full screen", exact: true });
await fsButton.waitFor({ timeout: 5000 });
check((await fsButton.count()) === 1, "Home shows the Full screen button");
await fsButton.click();
await page.waitForTimeout(400);
let active = await page.evaluate(() => Boolean(document.fullscreenElement));
check(active, "tapping it enters full screen");
check((await page.getByRole("button", { name: "Leave full screen" }).count()) === 1, "the button flips to Leave full screen");
await page.getByRole("button", { name: "Leave full screen" }).click();
await page.waitForTimeout(400);
active = await page.evaluate(() => Boolean(document.fullscreenElement));
check(!active, "tapping it again leaves full screen");

// 3. "Full screen" on in Settings: Start the booth enters it by itself.
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await tapChip("Full screen", "On");
check(
  (await page.evaluate(() => localStorage.getItem("sunday:fullscreenOnStart"))) === "true",
  "Settings stores fullscreenOnStart"
);
await page.goto(`${BASE}`, { waitUntil: "networkidle" });
// The button breathes (anim-breathe), so the actionability wait never settles;
// force keeps it a real tap — full screen still needs the user activation.
await page.getByRole("button", { name: /Start the booth/ }).click({ force: true });
await page.waitForURL("**/select", { timeout: 8000 });
await page.waitForTimeout(400);
active = await page.evaluate(() => Boolean(document.fullscreenElement));
check(active, "Start the booth enters full screen when the pref is on");
if (active) await page.evaluate(() => document.exitFullscreen().catch(() => null));
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await tapChip("Full screen", "Off"); // back to the default for later sections

// 4. Zoom lock on (default): every zoom gesture is cancelled, except where the
//    app owns its multi-touch.
await page.goto(`${BASE}`, { waitUntil: "networkidle" });
const prevented = await page.evaluate(() => {
  const out = {};
  const fire = (target, ev) => {
    target.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  out.gesturestart = fire(document, new Event("gesturestart", { cancelable: true }));
  out.gesturechange = fire(document, new Event("gesturechange", { cancelable: true }));
  out.twoFinger = fire(document.body, new TouchEvent("touchmove", {
    touches: [new Touch({ identifier: 1, target: document.body, clientX: 10, clientY: 10 }), new Touch({ identifier: 2, target: document.body, clientX: 40, clientY: 40 })],
    bubbles: true,
    cancelable: true,
  }));
  out.oneFinger = fire(document.body, new TouchEvent("touchmove", {
    touches: [new Touch({ identifier: 1, target: document.body, clientX: 10, clientY: 10 })],
    bubbles: true,
    cancelable: true,
  }));
  out.ctrlWheel = fire(document.body, new WheelEvent("wheel", { ctrlKey: true, bubbles: true, cancelable: true }));
  out.plainWheel = fire(document.body, new WheelEvent("wheel", { bubbles: true, cancelable: true }));
  out.ctrlPlus = fire(window, new KeyboardEvent("keydown", { key: "+", ctrlKey: true, cancelable: true }));
  out.cmdMinus = fire(window, new KeyboardEvent("keydown", { key: "-", metaKey: true, cancelable: true }));
  out.ctrlZero = fire(window, new KeyboardEvent("keydown", { key: "0", ctrlKey: true, cancelable: true }));
  out.plainZero = fire(window, new KeyboardEvent("keydown", { key: "0", cancelable: true }));
  return out;
});
check(prevented.gesturestart, "iOS gesturestart is cancelled");
check(prevented.gesturechange, "iOS gesturechange is cancelled");
check(prevented.twoFinger, "a two-finger touchmove is cancelled");
check(!prevented.oneFinger, "a one-finger touchmove is left alone");
check(prevented.ctrlWheel, "Ctrl+wheel is cancelled");
check(!prevented.plainWheel, "plain wheel scrolling is left alone");
check(prevented.ctrlPlus, "Ctrl + is cancelled");
check(prevented.cmdMinus, "Cmd - is cancelled");
check(prevented.ctrlZero, "Ctrl 0 is cancelled");
check(!prevented.plainZero, "plain 0 is left alone");

// 5. Studio keeps its own multi-touch: the canvas is .no-touch-scroll.
await page.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
const studio = await page.evaluate(() => {
  const canvas = document.querySelector(".no-touch-scroll");
  if (!canvas) return { found: false };
  const ev = new TouchEvent("touchmove", {
    touches: [
      new Touch({ identifier: 1, target: canvas, clientX: 10, clientY: 10 }),
      new Touch({ identifier: 2, target: canvas, clientX: 40, clientY: 40 }),
    ],
    bubbles: true,
    cancelable: true,
  });
  canvas.dispatchEvent(ev);
  return { found: true, prevented: ev.defaultPrevented };
});
check(studio.found, "Studio's canvas has .no-touch-scroll");
check(studio.found && !studio.prevented, "a two-finger touchmove inside the Studio canvas is NOT cancelled");

// 6. Text inputs never go below 16px, so iOS never zooms on focus. Every
//    input on the page, not just .field: the sync address inputs once sat at
//    the browser's 13.3px default and this check caught them. The sync inputs
//    only render with the switch on, so turn it on first.
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await page.getByRole("switch", { name: "Send finished strips to the laptop" }).click();
await page.waitForTimeout(300);
const inputPx = await page.evaluate(() => {
  const inputs = [...document.querySelectorAll("input, textarea, select")];
  if (inputs.length === 0) return { count: 0, min: -1 };
  return {
    count: inputs.length,
    min: Math.round(Math.min(...inputs.map((el) => parseFloat(getComputedStyle(el).fontSize)))),
  };
});
check(inputPx.count > 0, "Settings has inputs to measure", `${inputPx.count} inputs`);
check(inputPx.min >= 16, "text inputs are at least 16px", `${inputPx.min}px across ${inputPx.count} inputs`);

// 7. The manifest asks for fullscreen installs where supported.
const manifest = await page.evaluate(async () => await (await fetch("/manifest.webmanifest")).json());
check(
  Array.isArray(manifest.display_override) && manifest.display_override[0] === "fullscreen" && manifest.display_override.includes("standalone"),
  "manifest has display_override [fullscreen, standalone]",
  JSON.stringify(manifest.display_override)
);

// 8. Zoom lock off in Settings: nothing is cancelled anymore.
await tapChip("Zoom lock", "Off");
check((await page.evaluate(() => localStorage.getItem("sunday:zoomLock"))) === "false", "Settings stores zoomLock off");
await page.goto(`${BASE}`, { waitUntil: "networkidle" });
const stillBlocked = await page.evaluate(() => {
  const gesture = new Event("gesturestart", { cancelable: true });
  document.dispatchEvent(gesture);
  const pinch = new TouchEvent("touchmove", {
    touches: [
      new Touch({ identifier: 1, target: document.body, clientX: 10, clientY: 10 }),
      new Touch({ identifier: 2, target: document.body, clientX: 40, clientY: 40 }),
    ],
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(pinch);
  return { gesture: gesture.defaultPrevented, pinch: pinch.defaultPrevented };
});
check(!stillBlocked.gesture, "with the lock off, gesturestart is not cancelled");
check(!stillBlocked.pinch, "with the lock off, a two-finger touchmove is not cancelled");

await browser.close();
console.log(failed ? `display checks: ${failed} failed` : "display checks: all passed");
process.exit(failed ? 1 : 0);
