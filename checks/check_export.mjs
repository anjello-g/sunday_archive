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

const browser = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });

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
    } else if (init === "audio") {
      // Track every AudioContext the print machine makes and count scheduled
      // sounds, so the print-sound flows can be asserted (Safari suspends a
      // context after the share sheet; a replay or a later export must
      // recover).
      window.__acs = [];
      window.__starts = 0;
      localStorage.setItem("sunday:soundOn", "true");
      const OrigAC = window.AudioContext;
      class TrackedAC extends OrigAC {
        constructor(...args) {
          super(...args);
          window.__acs.push(this);
        }
      }
      window.AudioContext = TrackedAC;
      const origStart = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.__starts += 1;
        return origStart.apply(this, args);
      };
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

  // 5b. GIF playback controls (style-plan follow-ups): frame speed chips and
  //     a boomerang loop. Each change rebuilds the GIF: the downloaded bytes
  //     carry the new delay, and boomerang doubles back through the middle
  //     frames (3 shots -> 4 frames: 0,1,2,1).
  const gifInfo = (b) => {
    let i = 6; // past "GIF89a"
    const packed = b[i + 4]; // logical screen descriptor's packed byte
    i += 7; // past the descriptor
    if (packed & 0x80) i += 3 * (1 << ((packed & 7) + 1)); // global color table
    let frames = 0;
    let delay = null;
    while (i < b.length) {
      const block = b[i];
      if (block === 0x3b) break; // trailer
      if (block === 0x21) {
        const label = b[i + 1];
        i += 2;
        // block size, packed, delay lo, delay hi, transparent index
        if (label === 0xf9 && delay === null) delay = (b[i + 2] | (b[i + 3] << 8)) * 10; // ms
        while (b[i] !== 0) i += 1 + b[i]; // sub-blocks
        i += 1;
      } else if (block === 0x2c) {
        frames += 1;
        const p = b[i + 9];
        i += 10; // separator, left, top, width, height, packed
        if (p & 0x80) i += 3 * (1 << ((p & 7) + 1)); // local color table
        i += 1; // LZW min code size
        while (b[i] !== 0) i += 1 + b[i];
        i += 1;
      } else break;
    }
    return { frames, delay: delay ?? 0 };
  };
  const controls = page.getByRole("group", { name: "GIF playback" });
  check((await controls.count()) === 1, "GIF playback controls are on the card");
  const base = gifInfo(buf);
  check(base.frames === 3, "default GIF: one frame per shot", `${base.frames} frames`);
  check(base.delay === 600, "default GIF: Classic 600 ms frames", `${base.delay} ms`);

  const rebuilt = async () => {
    await page.waitForFunction(
      () => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Share the GIF") && !b.disabled),
      null,
      { timeout: 30000 }
    );
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 30000 }),
      page.getByRole("button", { name: "Save the GIF as a file" }).click(),
    ]);
    return readFileSync(await dl.path());
  };
  await controls.getByRole("button", { name: "Chill" }).click();
  const chill = gifInfo(await rebuilt());
  check(chill.delay === 900, "Chill rebuilds the GIF at 900 ms", `${chill.delay} ms`);
  check(chill.frames === 3, "speed does not change the frame count", `${chill.frames} frames`);
  await controls.getByRole("button", { name: "Boomerang" }).click();
  const boomerang = gifInfo(await rebuilt());
  check(boomerang.frames === 4, "boomerang swings back through the middle frames (3 shots -> 4 frames)", `${boomerang.frames} frames`);
  check(boomerang.delay === 900, "boomerang keeps the chosen speed", `${boomerang.delay} ms`);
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

// 7. Print sounds survive Safari's reality: the audio context gets suspended
//    after a share sheet or a lock, and can be closed outright. "Print again"
//    resumes (or replaces) it inside the tap, so a replay and a later export
//    still sound. And Start over lands on Select, like Projects' "start new".
{
  const { context, page } = await openPage("audio");
  // Real photos, so the strip and the GIF build like a real visit.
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
  // A real person unlocked audio on the way in (pick's "Looks good" or the
  // studio's "Done" tap); stand in for that tap.
  await page.evaluate(async () => {
    window.__unlockPrintAudio();
    const c = window.__acs[0];
    if (c && c.state !== "running") await c.resume();
  });
  const again = page.getByRole("button", { name: "Print again" });
  await again.waitFor({ timeout: 30000 });
  // The mount-time print may have started before this page could unlock
  // audio (openPage returns late); a print with the context unlocked is what
  // a real export sounds like, so establish it on the first replay.
  const baseline = await page.evaluate(() => window.__starts);
  await again.click();
  await page.waitForFunction((n) => window.__starts >= n + 2, baseline, { timeout: 30000 });
  check(true, "a print with unlocked audio chirps (feed + ding)");
  await again.waitFor({ timeout: 30000 });

  // A suspended context, like after the share sheet: the replay tap must
  // resume it inside the gesture, or the sounds stay off.
  await page.evaluate(async () => {
    await window.__acs[0].suspend();
  });
  check(
    (await page.evaluate(() => window.__acs[0].state)) === "suspended",
    "context suspended, like after a share sheet"
  );
  const suspendedBase = await page.evaluate(() => window.__starts);
  await again.click();
  await page.waitForFunction((n) => window.__starts >= n + 2, suspendedBase, { timeout: 30000 });
  check(true, "Print again replays the sounds after suspension");
  await again.waitFor({ timeout: 30000 });

  // A closed context — the one Safari kills: the tap swaps in a fresh one,
  // which is what makes a later export (Start over → shoot → export) sound.
  await page.evaluate(async () => {
    await window.__acs[0].close();
  });
  const before = await page.evaluate(() => window.__starts);
  await again.click();
  await page.waitForFunction((n) => window.__starts >= n + 2, before, { timeout: 30000 });
  check(true, "Print again sounds on a closed context too (fresh context)");
  await page.waitForFunction(
    () => window.__acs.length >= 2 && window.__acs[1].state === "running",
    null,
    { timeout: 30000 }
  );
  check(true, "the closed context was replaced by a running one");
  await again.waitFor({ timeout: 30000 });

  // Start over appears after a save; it goes back to template choice
  // (Select), session reset — like Projects' "start new".
  await page.waitForFunction(
    () => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Save the GIF") && !b.disabled),
    null,
    { timeout: 30000 }
  );
  const [saved] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.getByRole("button", { name: "Save the GIF as a file" }).click(),
  ]);
  check(saved, "the GIF is saved, so Start over appears");
  await page.getByRole("button", { name: "Start over" }).waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Start over" }).click();
  await page.waitForURL("**/select", { timeout: 30000 });
  check(true, "Start over lands on the Select page");
  const storeState = await page.evaluate(() => ({
    photos: window.__sundayStore.getState().photos.length,
  }));
  check(storeState.photos === 0, "Start over resets the session (no photos)");
  await context.close();
}

await browser.close();
console.log(failed ? `export checks: ${failed} failed` : "export checks: all passed");
process.exit(failed ? 1 : 0);
