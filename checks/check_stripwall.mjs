// Strip Wall check (display & wall plan, part 2): the wall-off life cycle.
//   wall off → a finished strip is kept nowhere, Export says so, Studio says so
//   wall on  → the strip lands on the wall, Settings counts it, /projects shows it
//   off again → /projects says the wall is off, Turn on re-enables, nothing deleted
//   Delete all strips → empty again
// Runs against the dev server on :3000. Run from the project folder:
//   node checks/check_stripwall.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_stripwall.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });

// The rows on /settings, in the shape check_settings looks at.
const rows = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("div")]
      .filter((d) => String(d.className).includes("justify-between"))
      .map((r) => ({
        title: r.querySelector("p")?.textContent || "?",
        w: Math.round(r.getBoundingClientRect().width),
        nested: Boolean(r.querySelector('div[class*="justify-between"]')),
      }))
  );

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

const wallPref = () => page.evaluate(() => localStorage.getItem("sunday:stripWallEnabled"));

// How many projects are in IndexedDB (the wall is store "projects").
const projectCount = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open("sunday-archive", 2);
        req.onsuccess = () => {
          const db = req.result;
          const rq = db.transaction("projects", "readonly").objectStore("projects").count();
          rq.onsuccess = () => {
            resolve(rq.result);
            db.close();
          };
          rq.onerror = () => resolve(-1);
        };
        req.onerror = () => resolve(-1);
      })
  );

// Drive the real booth flow (as smoke.mjs does) until Export, with the wall
// pref already set. The store survives the last hop: Export is reached by
// button taps (SPA navigation), never by a reload.
async function shootToExport() {
  await page.goto(`${BASE}/capture`, { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    const store = window.__sundayStore;
    store.getState().resetSession();
    const items = [];
    for (let i = 0; i < 4; i += 1) {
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
  await page.getByRole("button", { name: /Auto-pick best 4/ }).click();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: /Looks good/ }).click();
  await page.waitForURL("**/studio", { timeout: 8000 });
  await page.getByRole("button", { name: "Done" }).click();
  await page.waitForURL("**/export", { timeout: 8000 });
  await page.waitForTimeout(1200); // the autosave (thumb + IDB write) settles
}

// 1. Settings: the three new rows exist, none nested, phone widths.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  var page = await context.newPage();
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });

  const shapes = await rows();
  for (const title of ["Full screen", "Zoom lock", "Strip Wall"]) {
    const row = shapes.find((s) => s.title === title);
    check(Boolean(row), `the "${title}" row exists`);
  }
  check(shapes.every((s) => !s.nested), "no row nests another");
  const widths = new Set(shapes.map((s) => s.w));
  check(widths.size === 1, "every row spans the same full width", [...widths].join("px, "));
  await tapChip("Strip Wall", "Off");
  check((await wallPref()) === "false", "Strip Wall Off stores the pref");
  const usage = (await page.getByTestId("wall-usage").textContent()).trim();
  check(/^0 strips ·/.test(usage), "storage card counts 0 strips on a fresh browser", usage);
  await context.close();
}

// 2. Wall OFF: shoot a set, reach Export — kept nowhere, said in words.
{
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  page = await context.newPage();
  await page.goto(`${BASE}`, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.setItem("sunday:stripWallEnabled", "false"));

  await shootToExport();
  const saveState = await page.evaluate(() => window.__sundayStore.getState().saveState);
  check(saveState === "skipped", "wall off: the save is skipped, not failed", `saveState=${saveState}`);
  check(
    (await page.getByTestId("wall-card-text").textContent()).includes("Not kept"),
    "wall off: Export says Not kept on the wall card"
  );
  check((await page.getByRole("button", { name: "Open your wall" }).count()) === 0, "wall off: no Open your wall button");
  check(
    (await page.getByRole("button", { name: "Turn on in Settings" }).count()) === 1,
    "wall off: the card offers Turn on in Settings"
  );
  const saved = await projectCount();
  check(saved === 0, "wall off: IndexedDB keeps no project", `projects=${saved}`);

  // Studio's header stamp reads "Not kept · wall off", never "Save failed".
  // The store survives only across SPA hops, so use Export's Back button.
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.waitForURL("**/studio", { timeout: 8000 });
  await page.waitForTimeout(400);
  const stamp = (await page.locator("header span.t-stamp").allTextContents()).join("|");
  check(stamp.includes("Not kept · wall off"), "wall off: Studio says Not kept, not Save failed", `stamp=${stamp}`);
  await context.close();
}

// 3. Wall ON: the same flow lands the strip on the wall everywhere.
{
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  page = await context.newPage();
  await page.goto(`${BASE}`, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.setItem("sunday:stripWallEnabled", "true"));

  await shootToExport();
  const saveState = await page.evaluate(() => window.__sundayStore.getState().saveState);
  check(saveState === "saved", "wall on: the strip is saved", `saveState=${saveState}`);
  check(
    (await page.getByTestId("wall-card-text").textContent()).includes("Saved to your Strip Wall"),
    "wall on: Export says Saved to your Strip Wall"
  );
  check((await page.getByRole("button", { name: "Open your wall" }).count()) === 1, "wall on: Open your wall is back");
  check((await projectCount()) === 1, "wall on: one project in IndexedDB");

  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const usage = (await page.getByTestId("wall-usage").textContent()).trim();
  check(/^1 strip · \d/.test(usage), "wall on: Settings counts 1 strip and its MB", usage);

  await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
  check((await page.getByRole("button", { name: /Open / }).count()) >= 1, "wall on: /projects shows the strip");

  // 4. Off again: /projects says so, nothing is deleted, Turn on restores.
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await tapChip("Strip Wall", "Off");
  await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
  check((await page.getByTestId("wall-off-card").count()) === 1, "wall off: /projects shows the off card");
  check(
    (await page.getByTestId("wall-off-card").textContent()).includes("stay"),
    "wall off: the off card says the strips stay until deleted"
  );
  check((await projectCount()) === 1, "wall off: switching off deletes nothing");
  await page.getByTestId("wall-turn-on").click();
  await page.waitForTimeout(300);
  check((await page.getByTestId("wall-off-card").count()) === 0, "Turn on re-enables the wall at once");
  check((await wallPref()) === "true", "Turn on stores the pref");

  // 5. Delete all strips: confirm inline, wall empty, button disabled again.
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await page.getByTestId("wipe-wall").click();
  check((await page.getByTestId("wipe-wall-confirm").count()) === 1, "Delete all strips asks first");
  await page.getByTestId("wipe-wall-yes").click();
  await page.waitForTimeout(800);
  check((await projectCount()) === 0, "Delete all empties the wall");
  const usageAfter = (await page.getByTestId("wall-usage").textContent()).trim();
  check(/^0 strips ·/.test(usageAfter), "Settings counts 0 strips after the wipe", usageAfter);
  check(await page.getByTestId("wipe-wall").isDisabled(), "Delete all strips is disabled with nothing to delete");
  await context.close();
}

await browser.close();
console.log(failed ? `stripwall checks: ${failed} failed` : "stripwall checks: all passed");
process.exit(failed ? 1 : 0);
