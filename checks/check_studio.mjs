// Sunday Archive — studio checks at phone width (render counter, drag with
// one commit, bottom sheet, handles, tap cycling, frill bands, undo, slop).
// Run with the dev server up:
//
//   npm run dev                     # one terminal, in the project folder
//   node checks/check_studio.mjs    # also from the project folder
//
// Playwright and the layout data resolve from the folder this is run from,
// so the script can live anywhere inside the project.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
// The project is wherever you run this from; the layout data and the CSS
// below are read from there too.
const PROJECT = process.cwd();
try {
  readFileSync(`${PROJECT}/package.json`, "utf8");
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_studio.mjs");
  process.exit(2);
}
const require = createRequire(`${PROJECT}/package.json`);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const results = [];
const check = (name, ok, extra = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
};
const round = (n) => Math.round(n * 10) / 10;

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const cdp = await context.newCDPSession(page);

/** A finger that goes down, moves through `points`, and lifts. */
async function drag(points, { stepDelay = 40, lift = true, onHold } = {}) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [points[0]] });
  for (let i = 1; i < points.length; i += 1) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [points[i]] });
    await page.waitForTimeout(stepDelay);
  }
  if (onHold) await onHold();
  if (lift) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

// --- Get to the studio with four photos, as the smoke test does. -----------
await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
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
await page.waitForURL("**/pick", { timeout: 15000 });
await page.getByRole("button", { name: /Auto-pick best 4/ }).click();
await page.waitForTimeout(500);
await page.getByRole("button", { name: /Looks good/ }).click();
await page.waitForURL("**/studio", { timeout: 15000 });
await page.goto(`${BASE}/studio?renders=1`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);

const renders = () => page.evaluate(() => window.__studioRenders?.count ?? 0);
const overrides = () =>
  page.evaluate(() => {
    const s = window.__sundayStore.getState();
    return {
      els: s.elementOverrides.map((e) => ({ id: e.id, type: e.type, x: e.x, y: e.y, width: e.width, height: e.height, edge: e.edge, rotation: e.rotation })),
      past: s.past.length,
      layoutId: s.layoutId,
      shapeId: s.shapeId,
    };
  });
const boxOf = async (selector, nth = 0) => {
  const loc = page.locator(selector).nth(nth);
  if ((await loc.count()) === 0) return null;
  return loc.boundingBox();
};
const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

// --- Layout facts: units per CSS px on the strip. ---------------------------
let st = await overrides();
const layouts = JSON.parse(readFileSync(`${PROJECT}/src/data/layouts/layouts.v2.json`, "utf8"));
const entry = layouts.layouts[`${st.layoutId}:${st.shapeId}`];
const units = layouts.canvases[entry.canvas];
const canvas = await boxOf("canvas");
let scale = canvas.width / units.w; // CSS px per canvas unit
console.log(`strip ${units.w}x${units.h} units shown at ${round(canvas.width)}x${round(canvas.height)} CSS px (scale ${round(scale * 1000) / 1000})`);

const at = (ux, uy) => ({ x: canvas.x + ux * scale, y: canvas.y + uy * scale });
/** The strip is sized to the free area, so measure it again after the sheet opens. */
const remeasure = async () => {
  const box = await boxOf("canvas");
  if (box) {
    canvas.x = box.x;
    canvas.y = box.y;
    canvas.width = box.width;
    canvas.height = box.height;
    scale = box.width / units.w;
  }
};

// --- Idle: no renders over 2 seconds. ---------------------------------------
const idle0 = await renders();
await page.waitForTimeout(2000);
const idle1 = await renders();
check("idle: strip renders in 2 s", idle1 === idle0, `${idle1 - idle0}`);

// --- The bottom sheet (Stickers) stays under 40% of the screen. ------------
await page.locator(".dock-btn").nth(2).click(); // Stickers
await page.waitForTimeout(700);
const sheet = await boxOf('.tool-sheet[data-open="true"]');
const vh = page.viewportSize().height;
check("sheet is a bottom sheet under 40% of the screen", !!sheet && sheet.height <= vh * 0.4 + 0.5, sheet ? `height ${round(sheet.height)} of ${vh}` : "no open sheet");
check("sheet has a drag handle", (await page.locator(".sheet-grab").isVisible()) || (await boxOf(".sheet-grab")) !== null);
const sheetTop = sheet ? sheet.y : vh;

// --- Add a sticker with the sheet open: the strip stays visible above it. --
await page.getByRole("button", { name: "Add heart sticker" }).click();
await page.waitForTimeout(800);
const sheetAfter = await boxOf('.tool-sheet[data-open="true"]');
const canvas2 = await boxOf("canvas");
check("strip fits above the open sheet", canvas2.y + canvas2.height <= sheetAfter.y + 1, `strip bottom ${round(canvas2.y + canvas2.height)}, sheet top ${round(sheetAfter.y)}`);
await remeasure();
console.log(`with the sheet open: strip ${round(canvas.width)}x${round(canvas.height)} CSS px (scale ${round(scale * 1000) / 1000})`);
st = await overrides();
const heart = st.els.find((e) => e.type === "sticker");
check("sticker added and selected", !!heart && (await page.locator(".studio-frame-wrap").count()) === 1, heart?.id ?? "");
const frame = await boxOf(".studio-frame-wrap");
check("added sticker sits above the sheet", !!frame && frame.y + frame.height <= sheetAfter.y + 1, frame ? `frame bottom ${round(frame.y + frame.height)} vs sheet top ${round(sheetAfter.y)}` : "no frame");

// --- Handles: five, each at least 44 px, dots 28 px; tools 44 px. ----------
const handles = await page.locator(".studio-frame-wrap .studio-handle").evaluateAll((els) =>
  els.map((el) => {
    const r = el.getBoundingClientRect();
    const d = el.querySelector(".studio-handle-dot")?.getBoundingClientRect();
    return { w: r.width, h: r.height, dot: d ? Math.min(d.width, d.height) : 0 };
  })
);
check(
  "handles: 4 corners + rotate, 44 px hit areas, 28 px dots",
  handles.length === 5 && handles.every((h) => h.w >= 44 && h.h >= 44 && h.dot >= 28),
  JSON.stringify(handles)
);
const tools = await page.locator(".studio-frame-wrap .studio-tool").evaluateAll((els) => els.map((el) => Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height)));
check("delete and duplicate buttons are 44 px", tools.length === 2 && tools.every((t) => t >= 44), JSON.stringify(tools));

// --- Selecting never draws the strip. ---------------------------------------
const c0 = await renders();
const fc = centre(frame);
// A finger in the middle of a small element must reach the element, not a handle.
const atCentre = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [fc.x, fc.y]);
check("the middle of the frame is free of handles (a drag can start there)", atCentre === "CANVAS", atCentre);
await page.touchscreen.tap(fc.x, fc.y);
await page.waitForTimeout(500);
check("a tap on the strip draws nothing", (await renders()) === c0, `${(await renders()) - c0} draws`);

// --- A drag of 3 s: no draw while the finger moves, one on release. --------
const start = { x: heart.x, y: heart.y };
const pastBeforeDrag = (await overrides()).past;
const moves = [];
for (let i = 1; i <= 60; i += 1) moves.push({ x: fc.x + (60 * i) / 60, y: fc.y + (140 * i) / 60 });
let duringDrag = null;
await drag([fc, ...moves], {
  stepDelay: 50,
  onHold: async () => {
    await page.waitForTimeout(300);
    duringDrag = await renders();
  },
});
await page.waitForTimeout(600);
const cDrag = await renders();
check("drag (3 s): no strip draw while the finger is down", duringDrag === c0, `${duringDrag - c0} draws during the drag`);
check("drag: exactly one strip draw on release", cDrag === c0 + 1, `${cDrag - c0} draws after release`);
st = await overrides();
const moved = st.els.find((e) => e.id === heart.id);
check("drag: the store was written once (one undo step)", st.past === pastBeforeDrag + 1, `past ${pastBeforeDrag} -> ${st.past}`);
check(
  "drag: the sticker moved by the finger's distance",
  !!moved && Math.abs(moved.x - start.x - 60 / scale) < 2 && Math.abs(moved.y - start.y - 140 / scale) < 2,
  moved ? `dx=${round((moved.x - start.x) * scale)} dy=${round((moved.y - start.y) * scale)} CSS px` : "missing"
);

// --- Undo puts it back. ------------------------------------------------------
await page.getByRole("button", { name: "Undo" }).click();
await page.waitForTimeout(600);
st = await overrides();
const undone = st.els.find((e) => e.id === heart.id);
check("undo reverses the drag", !!undone && undone.x === start.x && undone.y === start.y, JSON.stringify({ x: undone?.x, y: undone?.y }));

// --- Slop: a 3 px move is a tap, nothing is written. ------------------------
const pastBefore = st.past;
await drag([fc, { x: fc.x + 3, y: fc.y + 2 }, { x: fc.x + 3, y: fc.y + 2 }]);
await page.waitForTimeout(500);
st = await overrides();
check("a 3 px move writes nothing", st.past === pastBefore && st.els.find((e) => e.id === heart.id)?.x === start.x, `past=${st.past}`);

// --- Tap cycling: two stickers on the same spot; the next tap picks the other.
await page.getByRole("button", { name: "Add star sticker" }).click();
await page.waitForTimeout(800);
st = await overrides();
const star = st.els.find((e) => e.type === "sticker" && e.id !== heart.id);
check("second sticker added", !!star, star?.id ?? "");
// Star is selected now (just added). Tap once: still the star (selected first).
await page.touchscreen.tap(fc.x, fc.y);
await page.waitForTimeout(400);
await page.locator('.studio-frame-wrap .studio-tool[aria-label="Delete"]').click();
await page.waitForTimeout(500);
st = await overrides();
check("first tap keeps the selected sticker on top (deleted the star)", !st.els.some((e) => e.id === star.id) && st.els.some((e) => e.id === heart.id), st.els.map((e) => e.id).join(","));

// Put the star back; now the heart is selected. A tap on the same spot
// twice: the first keeps the heart, the second picks the star underneath.
await page.getByRole("button", { name: "Add star sticker" }).click();
await page.waitForTimeout(800);
st = await overrides();
const star2 = st.els.find((e) => e.type === "sticker" && e.id !== heart.id);
// Select the heart first (tap twice: first = star (selected), second = heart).
await page.touchscreen.tap(fc.x, fc.y);
await page.waitForTimeout(300);
await page.touchscreen.tap(fc.x, fc.y);
await page.waitForTimeout(400);
await page.locator('.studio-frame-wrap .studio-tool[aria-label="Delete"]').click();
await page.waitForTimeout(500);
st = await overrides();
check("tapping the same spot again selects the next item underneath", !st.els.some((e) => e.id === heart.id) && st.els.some((e) => e.id === star2.id), st.els.map((e) => e.id).join(","));

// --- Frills: selected on the band they draw, not at 0,0. --------------------
await page.locator(".dock-btn").nth(3).click(); // Frills
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Add Lace frill" }).click();
await page.waitForTimeout(800);
st = await overrides();
const lace = st.els.find((e) => e.type === "frill");
check("frill added (Lace, sides)", !!lace?.edge && lace.edge === "sides", lace?.edge ?? "");
const bands = await page.locator(".studio-band").evaluateAll((els) => els.map((el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}));
check("frill shows its bands (left and right)", bands.length === 2, JSON.stringify(bands.map((b) => [round(b.w), round(b.h)])));
// --- The four edge chips: each a 44 px target, each moves the frill. --------
const chips = await page.locator('button[aria-label$=" edge"]').evaluateAll((els) =>
  els.map((el) => ({ label: el.getAttribute("aria-label"), h: el.getBoundingClientRect().height, w: el.getBoundingClientRect().width, pressed: el.getAttribute("aria-pressed") }))
);
check("frill has four edge chips of at least 44 px", chips.length === 4 && chips.every((c) => c.h >= 44 && c.w >= 44), JSON.stringify(chips));
check("the chip of the current edge is pressed", chips.find((c) => c.label === "Sides edge")?.pressed === "true", JSON.stringify(chips.map((c) => [c.label, c.pressed])));
for (const [label, edge, bandCount] of [["Bottom", "bottom", 1], ["Frame", "frame", 2], ["Top", "top", 1], ["Sides", "sides", 2]]) {
  await page.getByRole("button", { name: `${label} edge` }).click();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({
    edge: window.__sundayStore.getState().elementOverrides.find((e) => e.type === "frill")?.edge,
    bands: document.querySelectorAll(".studio-band").length,
  }));
  check(`the ${label} chip moves the frill to the ${edge}`, after.edge === edge && after.bands === bandCount, JSON.stringify(after));
}
// Deselect, then tap 6 CSS px inside the left band: the frill must be picked.
await page.locator(".dock-btn").nth(5).click(); // Layers (keeps the sheet)
await page.waitForTimeout(300);
await page.touchscreen.tap(fc.x, fc.y); // select the star (a sticker)
await page.waitForTimeout(300);
const bandTap = { x: canvas.x + 6, y: canvas.y + canvas.height / 2 };
await page.touchscreen.tap(bandTap.x, bandTap.y);
await page.waitForTimeout(400);
console.log("band tap:", JSON.stringify(await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  const s = window.__sundayStore.getState();
  return { at: el?.tagName + "." + el?.className, selected: s.selectedId, els: s.elementOverrides.map((e) => e.type + ":" + (e.edge ?? "")), tools: document.querySelectorAll(".studio-frill-tools").length, frame: document.querySelectorAll(".studio-frame-wrap").length };
}, [bandTap.x, bandTap.y])));
await page.locator('.studio-frill-tools .studio-tool[aria-label="Delete"]').click();
await page.waitForTimeout(500);
st = await overrides();
check("a tap on the band selects the frill (deleted it), not a 100x100 box at 0,0", !st.els.some((e) => e.type === "frill") && st.els.some((e) => e.id === star2.id), st.els.map((e) => e.type).join(","));

// --- Strip area: no text selection or callout. ------------------------------
// Chromium does not expose -webkit-touch-callout in computed styles (Safari
// only), so the rule is read from the stylesheet that covers the strip.
const stripCss = await page.locator("canvas").first().evaluate((el) => {
  const cs = getComputedStyle(el);
  let callout = false;
  const visit = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules) visit(rule.cssRules); // @layer, @media
      else if (rule.selectorText?.includes(".no-touch-scroll") && rule.style?.getPropertyValue("-webkit-touch-callout") === "none") callout = true;
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      visit(sheet.cssRules);
    } catch {
      // A cross-origin sheet has no readable rules.
    }
  }
  return { select: cs.userSelect || cs.webkitUserSelect, callout, covered: !!el.closest(".no-touch-scroll") };
});
// Blink drops properties it does not know from the CSSOM, so the rule is
// also read from the stylesheet source, which is what Safari applies.
const cssSource = readFileSync(`${PROJECT}/src/app/globals.css`, "utf8");
const ruleSource = /\.no-touch-scroll\s*\{[^}]*-webkit-touch-callout:\s*none/.test(cssSource);
stripCss.callout = stripCss.callout || ruleSource;
check("strip area: user-select none and no callout", stripCss.select === "none" && stripCss.callout && stripCss.covered, JSON.stringify(stripCss));

// --- Sticker catalog (v4 pack): the picker is the manifest, with tabs. ------
{
  // Close any open sheet first, then open the Stickers tool.
  const closeX = page.getByRole("button", { name: "Close panel" });
  if (await closeX.count()) await closeX.first().click().catch(() => {});
  await page.getByRole("button", { name: "Stickers" }).click();
  const tabs = page.locator('[role="tablist"][aria-label="Sticker categories"] [role="tab"]');
  check("sticker picker shows 7 category tabs", (await tabs.count()) === 7, `${await tabs.count()} tabs`);
  const labels = await tabs.allTextContents();
  check(
    "tabs are Basics, Cute, Christmas, Thanksgiving, Valentine, Lunar New Year, Halloween",
    JSON.stringify(labels) ===
      JSON.stringify(["Basics", "Cute", "Christmas", "Thanksgiving", "Valentine", "Lunar New Year", "Halloween"]),
    labels.join(",")
  );
  check("Basics is selected first", (await tabs.first().getAttribute("aria-selected")) === "true");
  const stickerButtons = page.locator('button[aria-label^="Add "][aria-label$=" sticker"]');
  check("Basics shows its 14 stickers", (await stickerButtons.count()) === 14, `${await stickerButtons.count()}`);
  await page.getByRole("tab", { name: "Christmas" }).click();
  check("Christmas shows its 14 stickers", (await stickerButtons.count()) === 14, `${await stickerButtons.count()}`);
  const before = await page.evaluate(() => window.__sundayStore.getState().elementOverrides.length);
  await page.getByRole("button", { name: "Add Candy cane sticker" }).click();
  const added = await page.evaluate(() => {
    const els = window.__sundayStore.getState().elementOverrides;
    const el = els[els.length - 1];
    return { count: els.length, type: el?.type, asset: el?.asset };
  });
  check(
    "tapping a Christmas sticker adds it to the strip",
    added.count === before + 1 && added.type === "sticker" && added.asset === "stickers/candy-cane.svg",
    JSON.stringify(added)
  );
  // The v5 occasion categories render in the picker too.
  await page.getByRole("tab", { name: "Valentine" }).click();
  check("Valentine shows its 5 stickers", (await stickerButtons.count()) === 5, `${await stickerButtons.count()}`);
  await page.getByRole("tab", { name: "Halloween" }).click();
  check("Halloween shows its 4 stickers", (await stickerButtons.count()) === 4, `${await stickerButtons.count()}`);
}

await browser.close();
if (errors.length) console.log("page errors:", errors.join(" | "));
const ok = results.every((r) => r.ok);
console.log(ok && !errors.length ? "studio checks: all passed" : "studio checks: FAILURES");
process.exit(ok && !errors.length ? 0 : 1);
