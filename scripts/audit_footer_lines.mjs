// Audit (fix plan item 3): a quick manual look at the footer lines of every
// template. Lists the templates whose footer has NO non-date line (there is
// nothing to carry the strip text) and the templates with TWO OR MORE
// non-date footer lines (the "largest font" pick must be the intended
// caption). Pure Node, no browser:
//   node scripts/audit_footer_lines.mjs
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const here = path.resolve("src/data");
const layouts = JSON.parse(readFileSync(path.join(here, "layouts", "layouts.v2.json"), "utf8")).layouts;
const templateFiles = readdirSync(path.join(here, "templates")).filter((f) => f.endsWith(".json"));

// The same split planTextLayout makes: a line centred above the first photo
// row of the template's own layout is a header line; everything else is the
// footer. A line that is nothing but {{date}} tokens and separators is the
// date line.
const isDateOnly = (text) => text.replace(/\{\{date[^}]*\}\}/g, "").replace(/[\s·|/\\\-—–,.:;()]+/g, "").length === 0;

const noCaption = [];
const manyCaptions = [];
let checked = 0;

for (const file of templateFiles) {
  const t = JSON.parse(readFileSync(path.join(here, "templates", file), "utf8"));
  if (!t.layout) continue; // index.json (the catalog), not a template
  const entry = layouts[`${t.layout.id}:${t.layout.shape}`];
  if (!entry) {
    noCaption.push(`${t.id}: no layout entry for ${t.layout.id}:${t.layout.shape}`);
    continue;
  }
  checked += 1;
  const firstPhotoTop = entry.slots[0]?.y ?? 0;
  const captions = [];
  let dateLines = 0;
  for (const el of t.elements ?? []) {
    if (el.type !== "text" || el.visible === false) continue;
    if (!(el.text || "").trim()) continue;
    const centre = (el.y ?? 0) + (el.height ?? 240) / 2;
    if (centre < firstPhotoTop) continue; // header: never touched
    if (isDateOnly(el.text)) dateLines += 1;
    else captions.push(`${el.id} ("${el.text.slice(0, 28)}", ${el.fontSize ?? "?"}px)`);
  }
  if (captions.length === 0) noCaption.push(`${t.id}: no non-date footer line (${dateLines} date lines)`);
  else if (captions.length > 1) manyCaptions.push(`${t.id}: ${captions.join(" + ")}`);
}

console.log(`audited ${checked} templates (footer = below the first photo row of the template's own layout)\n`);
console.log(`no caption line to carry the strip text (${noCaption.length}):`);
noCaption.forEach((l) => console.log(`  ${l}`));
console.log(`\ntwo or more non-date footer lines — the largest font is picked (${manyCaptions.length}):`);
manyCaptions.forEach((l) => console.log(`  ${l}`));
console.log(
  `\n${
    noCaption.length === 0 && manyCaptions.length === 0
      ? "every template has exactly one non-date footer line."
      : "these need a manual look before trusting the strip-text pick for them."
  }`
);
