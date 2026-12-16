// Check that the three token sources carry the same palette:
// public/assets/tokens/tokens.css, design-tokens.json and tailwind.config.ts.
// Usage: node scripts/check_tokens.mjs <project root>
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) {
  console.error("usage: node check_tokens.mjs <project root>");
  process.exit(2);
}
const read = (p) => readFileSync(join(root, p), "utf8");

const css = read("public/assets/tokens/tokens.css");
const json = JSON.parse(read("public/assets/tokens/design-tokens.json"));
const tw = read("tailwind.config.ts");

const cssVars = {};
for (const m of css.matchAll(/--c-([a-z-]+)\s*:\s*(#[0-9A-Fa-f]{6})/g)) cssVars[m[1]] = m[2].toUpperCase();

const expected = {
  paper: "#F5F2EA",
  "paper-deep": "#ECE7DA",
  ink: "#1B1A17",
  "ink-soft": "#55514A",
  blue: "#3A52E8",
  mist: "#D9E0FF",
  sun: "#FFD23F",
  blush: "#FFC6D3",
  tomato: "#F2553D",
  mint: "#BFE3C8",
};
const jsonFlat = {};
for (const [k, v] of Object.entries(json.color)) {
  if (typeof v === "string") jsonFlat[k] = v.toUpperCase();
  else {
    jsonFlat[k] = v.DEFAULT.toUpperCase();
    for (const [sub, hex] of Object.entries(v)) {
      if (sub !== "DEFAULT") jsonFlat[`${k}-${sub}`] = hex.toUpperCase();
    }
  }
}

let bad = 0;
for (const [name, hex] of Object.entries(expected)) {
  const inCss = cssVars[name];
  const inJson = jsonFlat[name];
  const inTw = tw.includes(`"${hex}"`) || tw.includes(`'${hex}'`);
  const ok = inCss === hex && inJson === hex && inTw;
  if (!ok) bad += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(10)} brief ${hex}  css ${inCss}  json ${inJson}  tailwind ${inTw ? hex : "missing"}`);
}
console.log(bad ? `${bad} palette mismatch(es)` : "palette agrees in all three places");
process.exit(bad ? 1 : 0);
