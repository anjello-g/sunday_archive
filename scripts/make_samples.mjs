// Resize the generated booth-style portraits into the project.
// The generator writes 1152x864 JPEGs with a .png name; the strips need 4:3
// landscape photos, so this is a plain resize to 800x600 with no crop.
// Usage: NODE_PATH=<global node_modules> node make_samples.mjs <raw dir> <project public/assets/samples dir>
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const [rawDir, outDir] = process.argv.slice(2);
if (!rawDir || !outDir) {
  console.error("usage: make_samples.mjs <raw dir> <samples dir>");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

let failed = 0;
for (let i = 1; i <= 6; i += 1) {
  const src = path.join(rawDir, `sample-${i}.png`);
  const dst = path.join(outDir, `sample-${i}.jpg`);
  const meta = await sharp(src).metadata();
  const info = await sharp(src).rotate().resize(800, 600, { fit: "cover", position: "centre" }).jpeg({ quality: 84, mozjpeg: true }).toFile(dst);
  const out = await sharp(dst).metadata();
  const ok = info.width === 800 && info.height === 600 && info.size > 15000;
  if (!ok) failed += 1;
  console.log(
    `${path.basename(dst)}: in ${meta.width}x${meta.height} -> ${out.width}x${out.height} ${out.format} ${info.size} bytes ${ok ? "ok" : "CHECK"}`
  );
}
process.exit(failed ? 1 : 0);
