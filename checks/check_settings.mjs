// Settings check (v4.2): the Event mode row must be its own row — it was
// nested inside "Mirror preview", so on a phone two stacked On/Off chip pairs
// sat unlabeled under Mirror preview, and the wrong "On" silently enabled
// Event mode, which hides Strip Wall and Settings everywhere. Also covers the
// way out: hold the wordmark on Home, the staff card, and turning it off.
// Runs against the dev server on :3000. Run from the project folder:
//   node checks/check_settings.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_settings.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });

// The old bug, seen from the DOM: a SettingRow (justify-between) containing
// another one. Returns the offending rows' titles.
const nestedRows = () =>
  page.evaluate(() => {
    const rows = [...document.querySelectorAll("div")].filter((d) =>
      String(d.className).includes("justify-between")
    );
    const nested = rows.filter((r) => r.querySelector('div[class*="justify-between"]'));
    return nested.map((r) => r.querySelector("p")?.textContent || "?");
  });

// Every labeled row with its width, so "Event mode" can be compared to the rest.
const rowShapes = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("div")]
      .filter((d) => String(d.className).includes("justify-between"))
      .map((r) => ({
        title: r.querySelector("p")?.textContent || "?",
        w: Math.round(r.getBoundingClientRect().width),
        nested: Boolean(r.querySelector('div[class*="justify-between"]')),
      }))
  );

const kioskPref = () => page.evaluate(() => localStorage.getItem("sunday:kioskMode"));

async function homeLinks() {
  return page.evaluate(() =>
    [...document.querySelectorAll('a[aria-label="Strip Wall"], a[aria-label="Settings"]')]
      .map((a) => a.getAttribute("aria-label"))
      .sort()
  );
}

// 1. Phone: no row nests another, and every row spans the card's full width.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  var page = await context.newPage();
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });

  const nested = await nestedRows();
  check(nested.length === 0, "no SettingRow is nested inside another", nested.join(", "));

  const shapes = await rowShapes();
  const widths = new Set(shapes.map((s) => s.w));
  check(widths.size === 1, "every settings row spans the same full width", [...widths].join("px, "));
  const event = shapes.find((s) => s.title === "Event mode");
  check(Boolean(event), "the Event mode row exists");
  check(
    Boolean(event && shapes.every((s) => s.w === event.w)),
    "Event mode is its own row, as wide as Timer and the rest"
  );
  await context.close();
}

// 2. The full accident and the way back: Event mode ON hides Strip Wall and
//    Settings on Home; holding the wordmark brings the staff card back; its
//    Settings link opens the page, where Event mode's own row turns it off.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await context.newPage();
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });

  // Tap the Event mode row's "On" — the exact mis-tap the old layout invited.
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll("div")].filter((d) =>
      String(d.className).includes("justify-between")
    );
    const row = rows.find((r) => r.textContent.includes("Event mode"));
    const on = [...row.querySelectorAll("button")].find((b) => b.textContent.trim() === "On");
    on.click();
  });
  check((await kioskPref()) === "true", "tapping Event mode's On stores the pref");

  await page.goto(`${BASE}`, { waitUntil: "networkidle" });
  check((await homeLinks()).length === 0, "on Home, Strip Wall and Settings are hidden in event mode");
  check(
    await page.getByText("event mode · hold the wordmark for settings").isVisible(),
    "the event-mode hint says how to get settings back"
  );

  // Hold the wordmark ~1 s: the staff card appears with both links.
  const wordmark = page.getByRole("heading", { name: "Sunday Archive" });
  const box = (await wordmark.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  const staff = page.locator(".staff-card");
  await staff.waitFor({ timeout: 5000 });
  check((await homeLinks()).join(",") === "Settings,Strip Wall", "holding the wordmark brings the staff links back");

  // Through the staff card into Settings, then Event mode Off.
  await staff.getByRole("link", { name: "Settings" }).click();
  await page.waitForURL("**/settings");
  check(true, "the staff card's Settings link opens the settings page");
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll("div")].filter((d) =>
      String(d.className).includes("justify-between")
    );
    const row = rows.find((r) => r.textContent.includes("Event mode"));
    const off = [...row.querySelectorAll("button")].find((b) => b.textContent.trim() === "Off");
    off.click();
  });
  check((await kioskPref()) === "false", "Event mode's own row turns it off");

  await page.goto(`${BASE}`, { waitUntil: "networkidle" });
  check(
    (await homeLinks()).join(",") === "Settings,Strip Wall",
    "Strip Wall and Settings are back on Home after turning event mode off"
  );
  await context.close();
}

// 3. iPad: same nesting rule holds where the accident was maybe waiting too.
{
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 } });
  page = await context.newPage();
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  const nested = await nestedRows();
  check(nested.length === 0, "iPad: no SettingRow is nested inside another", nested.join(", "));
  await page.goto(`${BASE}`, { waitUntil: "networkidle" });
  check((await homeLinks()).length === 2, "iPad: Strip Wall and Settings both on Home");
  await context.close();
}

await browser.close();
console.log(failed ? `settings checks: ${failed} failed` : "settings checks: all passed");
process.exit(failed ? 1 : 0);
