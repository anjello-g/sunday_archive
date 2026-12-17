// Render-consistency check (v3 plan, phases 1-2).
// 1) A strip rendered at different scales must look the same. Patterns were
//    built at a fixed pixel size, so the 2x export file showed them at half
//    the relative size of the editor — the reported bug. butter-dots
//    (tiny-dots) is rendered at 1x and 2x; the 2x result is downsampled to
//    1x and compared pixel by pixel.
// 2) Every template in the catalog renders without throwing and is itself
//    scale-consistent (0.5x vs 1x, downsampled) — 79 templates after the
//    trend pack.
// Playwright resolves from the folder this is run from (the project), so the
// script can live anywhere inside it. Run it from the project folder:
//   node checks/check_render.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_render.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
await page.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);

// Render one template at two scales, downsample both to the reference size,
// and return the pixel buffers. Sticker/frill assets are preloaded first so
// the renders include them. With `stripElements` the template's elements are
// removed, so the comparison sees the backdrop, pattern, slots, grain and
// edge passes only — text is exempt because a native-1x glyph raster and a
// 2x glyph downsampled differ in antialiasing coverage by nature, which is
// not a scale bug.
const renderPair = (templateId, sA, sB, w, h, stripElements = false) => page.evaluate(
  async ([id, scaleA, scaleB, ow, oh, strip]) => {
    const found = window.__sundayTemplates.find((x) => x.id === id);
    const t = strip ? { ...found, elements: [] } : found;
    const assets = Array.from(
      new Set(
        [...t.elements]
          .filter((el) => el.type === "sticker" || el.type === "frill")
          .map((el) => el.asset)
      )
    );
    await Promise.all(assets.map((p) => window.__awaitImage(window.__loadAssetImage(p))));
    const make = (s) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(600 * s);
      canvas.height = Math.round(1800 * s);
      const ctx = canvas.getContext("2d");
      window.__renderStrip(ctx, { template: t, layoutId: "4x1", shapeId: "landscape", photos: [], elementsOverride: [], drawBackground: true });
      const out = document.createElement("canvas");
      out.width = ow;
      out.height = oh;
      const octx = out.getContext("2d");
      octx.drawImage(canvas, 0, 0, ow, oh);
      // A light blur before comparing: resampling leaves antialiasing noise on
      // every edge, which is not what "consistent" is about. A pattern drawn
      // at the wrong relative size survives the blur; edge noise does not.
      const soft = document.createElement("canvas");
      soft.width = ow;
      soft.height = oh;
      const sctx = soft.getContext("2d");
      sctx.filter = "blur(1.5px)";
      sctx.drawImage(out, 0, 0);
      return sctx.getImageData(0, 0, ow, oh).data;
    };
    return { a: make(scaleA), b: make(scaleB) };
  },
  [templateId, sA, sB, w, h, stripElements]
);

const diffStats = (a, b) => {
  let sum = 0;
  let big = 0;
  const n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
    sum += d;
    if (d > 16) big += 1;
  }
  return { mean: sum / n, bigShare: big / n };
};

// 1. The reported bug, exactly: the 2x export vs the 1x look, on the
//    backdrop only (pattern + slots + grain + edge — no text, whose
//    antialiasing coverage differs between a native raster and a
//    downsampled one by nature).
{
  const { a, b } = await renderPair("butter-dots", 1, 2, 600, 1800, true);
  const s = diffStats(a, b);
  check(s.mean < 0.35 && s.bigShare < 0.006, "pattern template: 2x export matches the 1x look", `mean diff ${s.mean.toFixed(2)}, ${(s.bigShare * 100).toFixed(2)}% big`);
  const { a: fa, b: fb } = await renderPair("forest-plaid", 1, 2, 600, 1800, true);
  const fs = diffStats(fa, fb);
  check(fs.mean < 0.35 && fs.bigShare < 0.006, "plaid template: 2x export matches the 1x look", `mean diff ${fs.mean.toFixed(2)}, ${(fs.bigShare * 100).toFixed(2)}% big`);
}

// 2. The whole catalog: every template renders and is scale-consistent.
{
  const ids = await page.evaluate(() => window.__sundayTemplates.map((t) => t.id));
  check(ids.length === 79, "template catalog has 79 templates", `${ids.length} found`);
  const families = await page.evaluate(() =>
    window.__sundayTemplates.reduce((m, t) => {
      const f = t.family ?? "scrapbook";
      m[f] = (m[f] || 0) + 1;
      return m;
    }, {})
  );
  check(
    ["sky", "soft", "film", "gallery", "fresh", "scrapbook", "holiday"].every((f) => (families[f] ?? 0) >= 2),
    "every family has at least two templates",
    Object.entries(families).map(([f, n]) => `${f}:${n}`).join(" ")
  );
  let errors = 0;
  let over = 0;
  let worst = { id: "", mean: 0 };
  for (const id of ids) {
    try {
      // 1x vs 2x, both downsampled to the same 300x900 reference — the
      // comparison the export path actually promises.
      const { a, b } = await renderPair(id, 1, 2, 300, 900);
      const s = diffStats(a, b);
      if (s.mean > worst.mean) worst = { id, mean: s.mean };
      if (s.mean > 2.5) over += 1;
    } catch (e) {
      errors += 1;
      console.log(`     ${id}: render threw — ${e.message}`);
    }
  }
  check(errors === 0, "every template renders without throwing", `${errors} threw`);
  check(over === 0, "every template is scale-consistent (1x vs 2x)", `worst ${worst.id} mean diff ${worst.mean.toFixed(2)}, ${over} over`);
}

// 3. The Select screen: occasion chips, and seasonal ordering with faked
//    dates (the plan's own test for the season switch).
{
  await page.goto(`${BASE}/select`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const chips = page.locator('[role="group"][aria-label="Occasion filter"] button');
  check((await chips.count()) === 3, "occasion chips: All, Everyday, Holidays", `${await chips.count()} chips`);
  const pressed = await page.locator('[role="group"][aria-label="Occasion filter"] button[aria-pressed="true"]').allTextContents();
  check(JSON.stringify(pressed) === JSON.stringify(["All"]), "All is on first", pressed.join(","));
  const rollHeadings = () => page.locator(".roll-panel h2").allTextContents();
  check((await rollHeadings()).length === 7, "All shows all 7 family rolls", (await rollHeadings()).join(","));
  // Today (December) is inside the season: the Holiday roll leads.
  const todayOrder = await rollHeadings();
  check(todayOrder[0] === "Holiday", "in December the Holiday roll is first", todayOrder.join(","));
  await page.getByRole("button", { name: "Holidays", exact: true }).click();
  check(JSON.stringify(await rollHeadings()) === JSON.stringify(["Holiday"]), "Holidays shows only the Holiday roll", (await rollHeadings()).join(","));
  // Inside the Holiday roll, the season's occasion leads: from December 1 the
  // Christmas and New Year templates come first.
  const holidayFirstNames = await page
    .locator('.roll-panel ul[aria-labelledby^="rolls-holiday"] button')
    .evaluateAll((btns) => btns.slice(0, 8).map((b) => b.getAttribute("aria-label") || b.title || b.textContent.trim()));
  const occasions = await page.evaluate((names) => {
    const S = window.__sundaySeasons;
    return names.map((n) => S.occasionOf(window.__sundayTemplates.find((t) => t.name === n.replace(/^New\. /, ""))));
  }, holidayFirstNames);
  check(
    occasions.length === 8 && occasions.every((o) => o === "christmas" || o === "newyear"),
    "in December the Christmas and New Year templates lead the Holiday roll",
    occasions.join(",")
  );
  await page.getByRole("button", { name: "Everyday", exact: true }).click();
  check((await rollHeadings()).length === 6, "Everyday hides the Holiday roll", (await rollHeadings()).join(","));
  await page.getByRole("button", { name: "All", exact: true }).click();
  check((await rollHeadings()).length === 7, "All brings every roll back");
  // The pure season functions, with faked dates.
  const seasons = await page.evaluate(() => {
    const S = window.__sundaySeasons;
    const fams = window.__sundayTemplates
      .reduce((m, t) => {
        m.add(t.family);
        return m;
      }, new Set());
    const ids = [...fams];
    const holiday = window.__sundayTemplates.filter((t) => t.family === "holiday");
    return {
      dec: S.orderFamilies(ids.map((id) => ({ family: { id } })), new Date(2026, 11, 16)).map((g) => g.family.id),
      mar: S.orderFamilies(ids.map((id) => ({ family: { id } })), new Date(2027, 2, 14)).map((g) => g.family.id),
      novBefore: S.orderFamilies(ids.map((id) => ({ family: { id } })), new Date(2026, 10, 3)).map((g) => g.family.id),
      oct30: S.orderTemplates(holiday, new Date(2026, 9, 30)).slice(0, 4).map((t) => S.occasionOf(t)),
      tg2026: S.thanksgivingOf(2026).toDateString(),
      tg2027: S.thanksgivingOf(2027).toDateString(),
      dec5: S.orderTemplates(holiday, new Date(2026, 11, 5)).slice(0, 2).map((t) => S.occasionOf(t)),
      feb14: S.orderFamilies(ids.map((id) => ({ family: { id } })), new Date(2027, 1, 14)).map((g) => g.family.id),
      valFeb14: S.orderTemplates(holiday, new Date(2027, 1, 14)).slice(0, 4).map((t) => S.occasionOf(t)),
      // Feb 6 2027: both windows are open, so the 4 Valentine templates
      // (earlier in the catalog) lead, with the 4 Lunar New Year right behind.
      lnyFeb6: S.orderTemplates(holiday, new Date(2027, 1, 6)).slice(0, 8).map((t) => S.occasionOf(t)),
      halloweenOct15: S.orderTemplates(holiday, new Date(2026, 9, 15)).slice(0, 4).map((t) => S.occasionOf(t)),
      lateJan: S.orderTemplates(holiday, new Date(2027, 0, 26)).slice(0, 8).map((t) => S.occasionOf(t)),
    };
  });
  check(seasons.dec[0] === "holiday", "Dec 16: holiday family first");
  check(seasons.mar[seasons.mar.length - 1] === "holiday", "Mar 14: holiday family last (no season active)");
  check(seasons.novBefore[0] === "holiday", "Nov 3: inside the season, holiday first");
  check(
    seasons.oct30.every((o) => o === "thanksgiving" || o === "halloween"),
    "Oct 30: Thanksgiving and Halloween lead the Holiday roll",
    seasons.oct30.join(",")
  );
  check(seasons.tg2026.includes("Nov 26") && seasons.tg2027.includes("Nov 25"), "Thanksgiving is the fourth Thursday (Nov 26 2026, Nov 25 2027)", `${seasons.tg2026} / ${seasons.tg2027}`);
  check(
    seasons.dec5.every((o) => o === "christmas" || o === "newyear"),
    "Dec 5: Christmas and New Year lead",
    seasons.dec5.join(",")
  );
  check(seasons.feb14[0] === "holiday", "Feb 14: Valentine's window keeps the Holiday roll first");
  check(
    seasons.valFeb14.every((o) => o === "valentine"),
    "Feb 14: Valentine templates lead the Holiday roll",
    seasons.valFeb14.join(",")
  );
  check(
    seasons.lnyFeb6.length === 8 &&
      seasons.lnyFeb6.slice(0, 4).every((o) => o === "valentine") &&
      seasons.lnyFeb6.slice(4).every((o) => o === "lunar-new-year"),
    "Feb 6 (LNY 2027): Valentine leads, Lunar New Year right behind",
    seasons.lnyFeb6.join(",")
  );
  check(
    seasons.halloweenOct15.every((o) => o === "halloween"),
    "Oct 15: Halloween templates lead",
    seasons.halloweenOct15.join(",")
  );
  check(
    seasons.lateJan.every((o) => o === "valentine" || o === "lunar-new-year"),
    "Jan 26: Valentine and Lunar New Year both lead (overlapping windows)",
    seasons.lateJan.join(",")
  );
}

await browser.close();
console.log(failed ? `render checks: ${failed} failed` : "render checks: all passed");
process.exit(failed ? 1 : 0);
