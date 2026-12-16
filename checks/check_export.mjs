// Export page check (plan part C + A4): Save to Photos (the one share card;
// AirDrop lives in the same sheet), files-only share, the press-and-hold
// fallback with its reason, the 2x default, the debounced single prepare per
// toggle, and the polaroid GIF (frame = polaroid card on a paper backdrop).
// Playwright resolves from the folder this is run from (the project), so
// the script can live anywhere inside it. Run it from the project folder:
//   node checks/check_export.mjs
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
let chromium;
try {
  if (!existsSync("package.json")) throw new Error("not in the project folder");
  ({ chromium } = createRequire(path.resolve("package.json"))("playwright"));
} catch {
  console.error("Run this from the project folder (the one with package.json): node checks/check_export.mjs");
  process.exit(2);
}

const BASE = process.env.BASE ?? "http://localhost:3000";
let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch();

async function openPage(initShare) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript((init) => {
    window.__shares = [];
    window.__renders = 0;
    const origCreate = document.createElement.bind(document);
    document.createElement = (tag) => {
      const el = origCreate(tag);
      if (tag === "canvas") window.__renders += 1;
      return el;
    };
    if (init === "share") {
      navigator.canShare = () => true;
      navigator.share = async (data) => { window.__shares.push(data); return undefined; };
    } else if (init === "fail") {
      navigator.canShare = () => true;
      navigator.share = async () => { const e = new Error("NotAllowedError"); e.name = "NotAllowedError"; throw e; };
    } else if (init === "insecure") {
      Object.defineProperty(window, "isSecureContext", { get: () => false });
    }
  }, initShare);
  const page = await context.newPage();
  await page.goto(`${BASE}/capture`);
  await page.evaluate(() => {
    const make = () => { const c = document.createElement("canvas"); c.width = 400; c.height = 300; const x = c.getContext("2d"); x.fillStyle = "#c9a"; x.fillRect(0, 0, 400, 300); return c.toBlob(() => {}); };
    make();
    const shots = Array.from({ length: 4 }, (_, i) => ({ img: null, width: 400, height: 300, blob: null, fake: i }));
    window.__sundayStore.setState({ shots });
  });
  await page.goto(`${BASE}/export`);
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Save to Photos") || x.textContent.includes("Save to Files"));
    return b && !b.disabled;
  }, null, { timeout: 30000 }).catch(() => {});
  return { context, page };
}

// 1. No share sheet in this headless browser: the exact reason and the
//    press-and-hold picture appear on their own.
{
  const { context, page } = await openPage("none");
  await page.getByText("Save to Photos").first().waitFor();
  check(await page.getByText("This browser has no share sheet. Use Safari or Chrome, or the press-and-hold option.").count() > 0, "reason shown when there is no share sheet");
  const pics = await page.locator(".press-hold-picture").count();
  check(pics >= 1, "press-and-hold picture shown automatically");
  const disabled = await page.getByRole("button", { name: "Save to Photos" }).isDisabled();
  check(disabled, "Save to Photos is off when sharing is unsupported");
  check(await page.getByRole("button", { name: "Save to Photos" }).count() === 1, "one Save to Photos button");
  check((await page.getByRole("button", { name: "AirDrop", exact: true }).count()) === 0, "no separate AirDrop card");
  check(await page.getByText("AirDrop is in the same sheet").count() >= 1, "the card says AirDrop is in the sheet");
  check(await page.getByRole("button", { name: "Save as file" }).count() === 1, "Save as file button present");
  // Chromium does not support -webkit-touch-callout, so it drops that
  // declaration when it serializes the stylesheet. The rule is verified in
  // the CSS source, read from the project this script runs from.
  const cssSource = readFileSync("src/app/globals.css", "utf8");
  const rule = (cssSource.match(/\.press-hold-picture\s*\{[^}]*\}/) ?? [""])[0];
  check(rule.includes("-webkit-touch-callout: default") && rule.includes("user-select: auto"), "picture allows the system callout", rule ? "rule found in globals.css" : "rule missing");
  // The preview canvas must follow the strip's shape. --r is that ratio, set
  // by the page from the layout and the shape; 0.22 is the preview scale.
  const expected = await page.evaluate(() => {
    const el = document.querySelector("[style*='--r']");
    return el ? parseFloat(getComputedStyle(el).getPropertyValue("--r")) : 0;
  });
  const dims = await page.evaluate(() => {
    const c = document.querySelector("canvas[aria-label='Strip preview']");
    return c ? { w: c.width, h: c.height } : null;
  });
  check(!!dims && expected > 0 && Math.abs(dims.w / dims.h - expected) < 0.02, "preview made with the shape's ratio", dims ? `${dims.w}x${dims.h} vs --r ${expected.toFixed(3)}` : "no preview canvas");
  await context.close();
}

// 2. A share sheet that works: files only, no title or text.
{
  const { context, page } = await openPage("share");
  await page.getByRole("button", { name: "Save to Photos" }).click();
  await page.waitForFunction(() => window.__shares.length === 1, null, { timeout: 5000 });
  const data = await page.evaluate(() => ({ keys: Object.keys(window.__shares[0]), name: window.__shares[0].files[0].name, type: window.__shares[0].files[0].type }));
  check(JSON.stringify(data.keys) === '["files"]', "share sends files only", JSON.stringify(data.keys));
  check(data.type === "image/png", "default format is PNG", data.name);
  await page.getByRole("button", { name: "Format JPEG" }).click();
  await page.waitForTimeout(1500);
  const renders = await page.evaluate(() => window.__renders);
  await page.getByRole("button", { name: "Quality 300 dpi" }).click();
  await page.getByRole("button", { name: "Quality 600 dpi" }).click();
  await page.waitForTimeout(1200);
  const renders2 = await page.evaluate(() => window.__renders);
  check(renders2 - renders <= 4, "two quick toggles make one file", `${renders2 - renders} canvases`);
  await page.getByRole("button", { name: "Save to Photos" }).click();
  await page.waitForFunction(() => window.__shares.length === 2, null, { timeout: 5000 });
  const second = await page.evaluate(() => ({ type: window.__shares[1].files[0].type, name: window.__shares[1].files[0].name }));
  check(second.type === "image/jpeg", "JPEG after the toggle", second.name);
  await context.close();
}

// 3. A share that fails: no silent download, the full-screen picture opens.
{
  const { context, page } = await openPage("fail");
  let downloads = 0;
  page.on("download", () => { downloads += 1; });
  await page.getByRole("button", { name: "Save to Photos" }).click();
  await page.waitForTimeout(800);
  check(await page.getByRole("dialog", { name: "Press and hold to save" }).count() === 1, "full-screen picture after a failed share");
  check(downloads === 0, "no silent download after a failed share");
  await page.getByRole("button", { name: "Close the picture" }).click();
  check(await page.getByRole("dialog", { name: "Press and hold to save" }).count() === 0, "picture closes");
  await context.close();
}

// 4. Over http:// (not a secure context): the https reason.
{
  const { context, page } = await openPage("insecure");
  await page.getByText("Open the https:// link (not http:// or an IP address) to use the share sheet.").waitFor({ timeout: 10000 });
  check(true, "https reason shown when the context is not secure");
  await context.close();
}

// 5. The GIF: built in the background once the shots are placed, themed with
//    the chosen template's backdrop, then offered as "Share the GIF
//    (AirDrop, Photos)" with a plain file link underneath. This headless
//    browser has no share sheet, so Share falls back to a file download —
//    which is exactly the plan's fallback. Verified by downloading the GIF,
//    checking its magic bytes, and decoding the first frame in the page.
{
  const { context, page } = await openPage("none");
  await page.evaluate(async () => {
    const shots = [];
    for (let i = 0; i < 3; i += 1) {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 300;
      const x = c.getContext("2d");
      x.fillStyle = ["#E88AA3", "#A8D8C8", "#F2C94C"][i];
      x.fillRect(0, 0, 400, 300);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise((r) => {
        img.onload = r;
        img.src = url;
      });
      shots.push({ img, width: 400, height: 300, blob });
    }
    window.__sundayStore.setState({ photos: shots, shots, templateId: "dark-academia" });
  });
  // The GIF builds in the background; Share is disabled until it is ready.
  await page.waitForFunction(
    () => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Share the GIF") && !b.disabled),
    null,
    { timeout: 30000 }
  );
  check(
    (await page.getByRole("button", { name: "Save the GIF as a file" }).count()) === 1,
    "the plain 'Save the GIF as a file' link is there too"
  );
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.getByRole("button", { name: /Share the GIF/ }).click(),
  ]);
  const buf = readFileSync(await download.path());
  check(buf.length > 20000, "GIF downloads with real content (share fallback)", `${buf.length} bytes`);
  check(buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46, "file is a GIF", buf.subarray(0, 6).toString("latin1"));
  const pixels = await page.evaluate(async (b64) => {
    const img = new Image();
    await new Promise((r, j) => {
      img.onload = r;
      img.onerror = j;
      img.src = `data:image/gif;base64,${b64}`;
    });
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const at = (px, py) => Array.from(x.getImageData(px, py, 1, 1).data.slice(0, 3));
    return {
      w: img.width,
      h: img.height,
      center: at(Math.round(img.width / 2), Math.round(img.height / 2)),
      frame: at(Math.round(img.width / 2 - 195), Math.round(img.height / 2)),
      corner: at(10, 10),
      charm: at(66, 66),
    };
  }, buf.toString("base64"));
  const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
  check(near(pixels.center, [232, 138, 163], 34), "GIF frame 1: the photo shows in the middle", JSON.stringify(pixels.center));
  check(near(pixels.frame, [255, 253, 249], 14), "GIF frame 1: the polaroid's white frame around it", JSON.stringify(pixels.frame));
  // dark-academia's base #2A211B, lightened by its 15% paper-grain tile and the
  // vignette — the point is that the GIF follows the template, not the old
  // fixed warm paper (239, 231, 218).
  check(near(pixels.corner, [70, 60, 53], 32), "GIF backdrop follows the template (dark academia ink)", JSON.stringify(pixels.corner));
  check(!near(pixels.corner, [239, 231, 218], 25), "GIF backdrop is not the old fixed warm paper");
  check(pixels.h <= 660, "GIF stays a shareable size", `${pixels.w}x${pixels.h}`);
  // The template's first sticker leans on the card's top-left corner.
  const charmDelta = Math.abs(pixels.charm[0] - pixels.corner[0]) + Math.abs(pixels.charm[1] - pixels.corner[1]) + Math.abs(pixels.charm[2] - pixels.corner[2]);
  check(charmDelta > 60, "GIF frame 1: the template's sticker charm is painted on the card corner", `corner ${JSON.stringify(pixels.corner)} vs charm ${JSON.stringify(pixels.charm)}`);
  // The plain file link downloads the same GIF directly.
  const [download2] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.getByRole("button", { name: "Save the GIF as a file" }).click(),
  ]);
  const buf2 = readFileSync(await download2.path());
  check(buf2.length === buf.length, "Save the GIF as a file downloads the same bytes", `${buf2.length} vs ${buf.length}`);
  await context.close();
}

// 6. Where a share sheet exists, Share hands the pre-built GIF file to
//    navigator.share — files only, no download.
{
  const { context, page } = await openPage("share");
  await page.evaluate(async () => {
    const shots = [];
    for (let i = 0; i < 2; i += 1) {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 300;
      const x = c.getContext("2d");
      x.fillStyle = "#A8D8C8";
      x.fillRect(0, 0, 400, 300);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise((r) => {
        img.onload = r;
        img.src = url;
      });
      shots.push({ img, width: 400, height: 300, blob });
    }
    window.__sundayStore.setState({ photos: shots, shots });
  });
  await page.waitForFunction(
    () => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Share the GIF") && !b.disabled),
    null,
    { timeout: 30000 }
  );
  let downloadFired = false;
  page.on("download", () => {
    downloadFired = true;
  });
  await page.getByRole("button", { name: /Share the GIF/ }).click();
  await page.waitForFunction(
    () => window.__shares.length > 0,
    null,
    { timeout: 30000 }
  );
  // A File does not survive evaluate's JSON round-trip, so the fields are read
  // inside the page.
  const share = await page.evaluate(() => {
    const s = window.__shares[0];
    return {
      fileNames: (s.files ?? []).map((f) => f.name),
      fileTypes: (s.files ?? []).map((f) => f.type),
      keys: Object.keys(s).sort(),
    };
  });
  check(share.fileNames.length === 1, "share sheet called with one file, nothing else");
  check(share.fileNames[0]?.endsWith(".gif"), "the shared file is the GIF", String(share.fileNames[0]));
  check(share.fileTypes[0] === "image/gif", "the shared file is typed image/gif", String(share.fileTypes[0]));
  check(JSON.stringify(share.keys) === JSON.stringify(["files"]), "no title or text next to the file (iOS target rules)", share.keys.join(","));
  await page.waitForTimeout(600);
  check(!downloadFired, "no fallback download when the share sheet took it");
  await context.close();
}

await browser.close();
console.log(failed ? `export checks: ${failed} failed` : "export checks: all passed");
process.exit(failed ? 1 : 0);
