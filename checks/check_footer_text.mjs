// Strip text check (fix plan item 3): for EVERY template the pure function
// changes exactly one footer line (the caption), leaves date lines and header
// lines alone, lets a Studio edit win, and does nothing when the setting is
// off. Then the Settings card itself (field, counter, preview) and the
// freeze-on-save of a real strip. Runs against the dev server on :3000. Run
// from the project folder:
//   node checks/check_footer_text.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_footer_text.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// The pure functions are exposed in dev once a page that renders has loaded.
await page.goto(`${BASE}`, { waitUntil: "networkidle" });
await page.waitForFunction(
  () => window.__applyFooterText && window.__footerEditsForSave && window.__sundayTemplates,
  null,
  { timeout: 20000 }
);

// 1. Every template: exactly one changed footer line with the typed text,
//    everything else byte-identical; date-only lines hidden (not deleted)
//    when "Keep the date" is off; an edit wins; off changes nothing.
const audit = await page.evaluate(() => {
  const { __applyFooterText: apply, __footerEditsForSave: editsFor } = window;
  // Templates whose footer is only a date line (see scripts/audit_footer_lines.mjs):
  // there is no caption for the strip text to ride on, so nothing changes.
  const NO_CAPTION = new Set(["polaroid-grid", "scrapbook"]);
  const out = { total: 0, templates: [], odd: [], noCaption: [] };
  for (const t of window.__sundayTemplates) {
    out.total += 1;
    const settings = { on: true, text: "TESTCAP", keepDate: true };
    const changed = apply(t.elements, t, settings, new Set());
    const diffs = [];
    t.elements.forEach((el, i) => {
      const a = JSON.stringify(el);
      const b = JSON.stringify(changed[i]);
      if (a !== b) diffs.push({ id: el.id, type: el.type, before: el, after: changed[i] });
    });
    if (diffs.length === 0) {
      if (NO_CAPTION.has(t.id)) out.noCaption.push(t.id);
      else out.odd.push(`${t.id}: no caption line, not in the known set`);
      continue;
    }
    if (diffs.length !== 1 || diffs[0].type !== "text" || diffs[0].after.text !== "TESTCAP") {
      out.odd.push(`${t.id}: ${diffs.length} changed (${diffs.map((d) => d.id).join(",")})`);
      continue;
    }
    // The changed line keeps everything but its text.
    const { text: _t, ...beforeRest } = diffs[0].before;
    const { text: _t2, ...afterRest } = diffs[0].after;
    if (JSON.stringify(beforeRest) !== JSON.stringify(afterRest)) {
      out.odd.push(`${t.id}: caption style changed too`);
      continue;
    }
    out.templates.push({ id: t.id, captionId: diffs[0].id });
  }
  // Keep-date off: date-only lines are hidden, others untouched.
  out.hideIssues = [];
  for (const t of window.__sundayTemplates) {
    const withKeep = apply(t.elements, t, { on: true, text: "TESTCAP", keepDate: true }, new Set());
    const noKeep = apply(t.elements, t, { on: true, text: "TESTCAP", keepDate: false }, new Set());
    t.elements.forEach((el, i) => {
      const kept = JSON.stringify(withKeep[i]);
      const notKept = JSON.stringify(noKeep[i]);
      if (kept === notKept) return;
      // It changed: it must be a text line newly hidden (visible: false).
      const after = noKeep[i];
      const okChange = el.type === "text" && after.visible === false && JSON.stringify({ ...after, visible: undefined }) === JSON.stringify({ ...withKeep[i], visible: undefined });
      if (!okChange) out.hideIssues.push(`${t.id}/${el.id}`);
    });
  }
  // An edit wins: the caption overridden by the person keeps their text.
  out.editWins = 0;
  out.editBroken = [];
  for (const { id, captionId } of out.templates) {
    const t = window.__sundayTemplates.find((x) => x.id === id);
    const cap = t.elements.find((e) => e.id === captionId);
    const merged = t.elements.map((e) => (e.id === captionId ? { ...e, text: "MYEDIT" } : e));
    const outEls = apply(merged, t, { on: true, text: "TESTCAP", keepDate: true }, new Set([captionId]));
    const after = outEls.find((e) => e.id === captionId);
    if (after && after.text === "MYEDIT") out.editWins += 1;
    else out.editBroken.push(id);
  }
  // Off: nothing changes at all (same array identity).
  out.offIdentity = window.__sundayTemplates.every(
    (t) => apply(t.elements, t, { on: false, text: "TESTCAP", keepDate: true }, new Set()) === t.elements
  );
  // Freeze: the saved-edit form carries the caption text.
  out.freezeIssues = [];
  for (const { id, captionId } of out.templates) {
    const t = window.__sundayTemplates.find((x) => x.id === id);
    const edits = editsFor(t, [], { on: true, text: "TESTCAP", keepDate: true });
    if (edits.some((e) => e.id === captionId && e.text === "TESTCAP")) continue;
    out.freezeIssues.push(id);
  }
  return out;
});

check(audit.total >= 70, "the template catalog loaded", `${audit.total} templates`);
check(audit.odd.length === 0, "every template: at most one footer line carries the typed text", audit.odd.slice(0, 4).join(" | "));
check(
  audit.templates.length + audit.noCaption.length === audit.total,
  "every template either carries the caption or is a known date-only footer",
  `${audit.templates.length} carry, ${audit.noCaption.length} date-only (${audit.noCaption.join(", ")})`
);
check(audit.hideIssues.length === 0, "keep-date off only hides date lines", audit.hideIssues.slice(0, 4).join(" | "));
check(audit.editWins === audit.templates.length, "a Studio edit of the caption always wins", audit.editBroken.slice(0, 4).join(" | "));
check(audit.offIdentity, "the setting off changes nothing (same elements)");
check(audit.freezeIssues.length === 0, "freeze-on-save writes the caption as an ordinary edit", audit.freezeIssues.slice(0, 4).join(" | "));

// 2. The Settings card: the field, the counter, the preview, and turning it
// on and off.
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
// The "Use on every style" row's On chip (the page has many On chips).
await page.evaluate(() => {
  const rows = [...document.querySelectorAll("div")].filter((d) => String(d.className).includes("justify-between"));
  const row = rows.find((r) => (r.querySelector("p")?.textContent || "") === "Use on every style");
  [...row.querySelectorAll("button")].find((b) => b.textContent.trim() === "On").click();
});
await page.waitForTimeout(300);
const input = page.getByTestId("footer-text-input");
await input.fill("our sunday");
await page.waitForTimeout(600); // the debounce is 250 ms
check(
  (await page.evaluate(() => localStorage.getItem("sunday:footerText"))) === JSON.stringify("our sunday"),
  "the field stores the text after typing stops"
);
const counter = await page.locator("label:has(#footer-text) + p, #footer-text ~ p").first().textContent();
check(/\b\d+\/32\b/.test(counter ?? ""), "the counter shows the length", (counter ?? "").trim());
const preview = page.getByTestId("footer-preview");
await preview.waitFor({ timeout: 5000 });
const previewPainted = await preview.evaluate((el) => {
  const c = el.getContext("2d");
  const { data } = c.getImageData(0, 0, el.width, el.height);
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) ink += 1;
  return ink > 50 ? ink : 0;
});
check(previewPainted > 0, "the live preview paints a strip", `${previewPainted} ink pixels`);
await page.getByRole("button", { name: "Use each style's own text" }).click();
check(
  (await page.evaluate(() => localStorage.getItem("sunday:footerTextOn"))) === "false",
  "Use each style's own text turns the setting off"
);

// 3. Freeze on a real save: a strip exported with the setting on carries the
//    caption in its saved overrides.
await page.evaluate(() => {
  localStorage.setItem("sunday:footerTextOn", "true");
  localStorage.setItem("sunday:footerText", JSON.stringify("frozen words"));
});
await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
await page.evaluate(async () => {
  const store = window.__sundayStore;
  store.getState().resetSession();
  const items = [];
  for (let i = 0; i < 4; i += 1) {
    const blob = await (await fetch(`/assets/samples/sample-${(i % 6) + 1}.jpg`)).blob();
    const url = URL.createObjectURL(blob);
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = url;
    });
    items.push({ img, width: img.naturalWidth, height: img.naturalHeight, blob });
  }
  store.setState({ shots: items, selection: [], favourites: [1, 3], shootCount: 4, retakeSlot: null, retakeFrom: null });
});
await page.waitForURL("**/pick", { timeout: 8000 });
await page.getByRole("button", { name: /Auto-pick best 4/ }).click();
await page.waitForTimeout(700);
await page.getByRole("button", { name: /Looks good/ }).click();
await page.waitForURL("**/studio", { timeout: 8000 });
await page.getByRole("button", { name: "Done" }).click();
await page.waitForURL("**/export", { timeout: 8000 });
await page.waitForFunction(() => window.__sundayStore.getState().saveState === "saved", null, { timeout: 15000 });
const frozen = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const req = indexedDB.open("sunday-archive", 2);
      req.onsuccess = () => {
        const db = req.result;
        const rq = db.transaction("projects", "readonly").objectStore("projects").getAll();
        rq.onsuccess = () => {
          const projects = rq.result.sort((a, b) => b.updatedAt - a.updatedAt);
          const p = projects[0];
          resolve(p ? p.elementOverrides.filter((e) => e.type === "text").map((e) => e.text) : null);
          db.close();
        };
        rq.onerror = () => resolve(null);
      };
      req.onerror = () => resolve(null);
    })
);
check(
  Array.isArray(frozen) && frozen.includes("frozen words"),
  "the saved strip carries the caption as an ordinary edit",
  JSON.stringify(frozen)
);

check(errors.length === 0, "no page errors", errors.join(" | "));
await browser.close();
console.log(failed ? `footer checks: ${failed} failed` : "footer checks: all passed");
process.exit(failed ? 1 : 0);
