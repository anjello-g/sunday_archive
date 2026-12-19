// Sunday Archive — GIF of the shots (plan: "GIF from the shots", v4 themed).
// Each frame is a polaroid: the shot sits in a white card with a wide bottom
// caption (the Sunday Archive stamp and the date), tilted a little left and
// right in turn. The backdrop follows the chosen strip's template — its
// background and a couple of its stickers — so a Christmas strip makes a
// Christmas GIF; without a template it falls back to warm paper. One frame
// per shot, looping forever. Small enough to share. The encoder is the
// MIT-licensed gifenc build vendored next to this file, so the project builds
// with no extra dependency to install.

import { GIFEncoder, quantize, applyPalette } from "./vendor/gifenc.js";
import { awaitFonts, getCSSFont, loadAssetImage, awaitImage } from "@/lib/rendering/renderer";
import { drawBackground } from "@/lib/rendering/draw";
import { footerSettingsFromPrefs, FOOTER_TEXT_MAX } from "@/lib/templates/footerText";
import type { PhotoSource } from "@/lib/rendering/renderer";
import type { TemplateFile } from "@/types";

export interface ShotGifOptions {
  /** Canvas width in px (height follows the polaroid). Default 480. */
  width?: number;
  /** Time a frame stays on screen, ms. */
  delayMs?: number;
  /** Cut ratio width/height of the shots' shape — 4/3, 3/4 or 1. Default 4/3. */
  ratio?: number;
  /** Theme the backdrop with this template's background and stickers. */
  template?: TemplateFile;
  /** Play the frames forward, then back again (style plan follow-up). The
   * turn-around frames are not repeated, so the swing stays smooth. */
  boomerang?: boolean;
}

// Polaroid anatomy, relative to the card.
const FRAME_SIDE = 18; // white band left/right of the photo
const FRAME_TOP = 18; // white band above the photo
const FRAME_BOTTOM = 88; // the wide caption band below the photo
const BACKDROP_MARGIN = 36; // backdrop showing around the card
const MAX_HEIGHT = 640; // keep a tall (portrait) shape's GIF reasonable

export async function renderShotGif(
  photos: PhotoSource[],
  opts: ShotGifOptions = {}
): Promise<Blob> {
  const canvasW = opts.width ?? 480;
  const ratio = opts.ratio ?? 4 / 3;
  const delay = opts.delayMs ?? 600;
  const frames = photos.filter((p) => p.img && p.img.naturalWidth > 0);
  if (frames.length === 0) throw new Error("No shots to encode");

  // Boomerang: forward through the shots, then back — skipping the frames at
  // each turn so the swing does not hold twice on the same card.
  const forward = frames.map((_, i) => i);
  const sequence = opts.boomerang && frames.length > 2
    ? [...forward, ...forward.slice(1, -1).reverse()]
    : forward;

  await awaitFonts();
  // The handwritten stamp: the strip-text setting's words when it is on
  // (fix plan item 3), else the app's own name. The stamp's own characters
  // must load in the face that will draw them.
  const footer = footerSettingsFromPrefs();
  const stampText = footer.on ? footer.text.trim().slice(0, FOOTER_TEXT_MAX) || "sunday archive" : "sunday archive";
  await awaitFonts([{ id: "gif-stamp", type: "text", text: stampText, fontFamily: "Gaegu", fontWeight: 700 }]);

  // Theme: the template's background, and up to two of its stickers as
  // charms on the polaroid. Preloaded once; a sticker that fails to load is
  // quietly skipped.
  const tpl = opts.template;
  let charms: Array<{ img: HTMLImageElement }> = [];
  if (tpl) {
    const assets = tpl.elements
      .filter((el): el is typeof el & { asset: string } => el.type === "sticker" && !!el.asset)
      .slice(0, 2)
      .map((el) => el.asset);
    charms = await Promise.all(
      assets.map(async (p) => {
        const img = loadAssetImage(p);
        await awaitImage(img);
        return img.naturalWidth > 0 ? { img } : null;
      })
    ).then((list) => list.filter((c): c is { img: HTMLImageElement } => c !== null));
  }

  // Fit the polaroid: the photo keeps the shape's ratio, the card adds the
  // frame bands, and the backdrop shows around it.
  let photoW = Math.min(canvasW - 2 * BACKDROP_MARGIN - 2 * FRAME_SIDE, 400);
  let photoH = photoW / ratio;
  const cardH = photoH + FRAME_TOP + FRAME_BOTTOM;
  if (cardH + 2 * BACKDROP_MARGIN > MAX_HEIGHT) {
    photoH = MAX_HEIGHT - FRAME_TOP - FRAME_BOTTOM - 2 * BACKDROP_MARGIN;
    photoW = photoH * ratio;
  }
  const cardW = photoW + 2 * FRAME_SIDE;
  const cardHeight = photoH + FRAME_TOP + FRAME_BOTTOM;
  const W = Math.max(320, Math.round(cardW + 2 * BACKDROP_MARGIN));
  const H = Math.round(cardHeight + 2 * BACKDROP_MARGIN);
  const charmSize = Math.min(76, Math.round(cardW * 0.2), FRAME_BOTTOM + 20);

  const date = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const gif = GIFEncoder();
  for (let i = 0; i < sequence.length; i += 1) {
    const photo = frames[sequence[i]];
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No 2D context");

    // The backdrop: the template's own background (base + pattern overlays),
    // or warm paper when no template is given. A whisper of a vignette in the
    // corners makes the card sit on it either way.
    if (tpl) {
      drawBackground(ctx, tpl.background.base, tpl.background.overlays, W, H, 1);
    } else {
      ctx.fillStyle = "#EFE7DA";
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W / 2, H * 0.3, 0, W / 2, H * 0.3, Math.max(W, H) * 0.75);
      glow.addColorStop(0, "rgba(255,255,255,0.55)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
    }
    const vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.72);
    vignette.addColorStop(0, "rgba(27,26,23,0)");
    vignette.addColorStop(1, "rgba(27,26,23,0.06)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    // The polaroid card, tilted a little in turn like prints pinned up.
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(((i % 2 === 0 ? -2 : 2) * Math.PI) / 180);
    ctx.shadowColor = "rgba(43,39,36,0.28)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#FFFDF9";
    ctx.fillRect(-cardW / 2, -cardHeight / 2, cardW, cardHeight);
    ctx.restore();

    // The photo, cover-fit into the card's window (same crop the slots use).
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(((i % 2 === 0 ? -2 : 2) * Math.PI) / 180);
    ctx.beginPath();
    ctx.rect(-photoW / 2, -cardHeight / 2 + FRAME_TOP, photoW, photoH);
    ctx.clip();
    const scale = Math.max(photoW / photo.width, photoH / photo.height);
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.drawImage(photo.img!, (-dw) / 2, -cardHeight / 2 + FRAME_TOP + (photoH - dh) / 2, dw, dh);
    ctx.restore();

    // The handwritten band: the stamp and the date under the photo.
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(((i % 2 === 0 ? -2 : 2) * Math.PI) / 180);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#2B2724";
    // The stamp shrinks to fit the card, the way the strip planner shrinks a
    // line to its band — up to 32 characters still read at card width.
    let stampSize = Math.round(cardW / 12);
    ctx.font = `700 ${stampSize}px ${getCSSFont("Gaegu")}`;
    const stampWidth = ctx.measureText(stampText).width;
    if (stampWidth > cardW * 0.88) stampSize = Math.max(10, Math.round((stampSize * cardW * 0.88) / stampWidth));
    ctx.font = `700 ${stampSize}px ${getCSSFont("Gaegu")}`;
    ctx.fillText(stampText, 0, cardHeight / 2 - FRAME_BOTTOM / 2 - 2);
    ctx.fillStyle = "#8A8272";
    ctx.font = `500 ${Math.max(11, Math.round(cardW / 30))}px ${getCSSFont("DM Mono")}`;
    ctx.fillText(date, 0, cardHeight / 2 - FRAME_BOTTOM / 4 + 8);
    ctx.restore();

    // The template's charms, rotated with the card: the first sticker leans
    // on the card's top corner, the second sits in the caption band.
    if (charms.length > 0) {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(((i % 2 === 0 ? -2 : 2) * Math.PI) / 180);
      const c0 = charms[0].img;
      ctx.save();
      ctx.translate(-cardW / 2 + charmSize / 2 - 8, -cardHeight / 2 + charmSize / 2 - 8);
      ctx.rotate((-12 * Math.PI) / 180);
      ctx.drawImage(c0, -charmSize / 2, -charmSize / 2, charmSize, charmSize);
      ctx.restore();
      if (charms.length > 1) {
        const c1 = charms[1].img;
        ctx.save();
        ctx.translate(cardW / 2 - charmSize / 2 - 18, cardHeight / 2 - FRAME_BOTTOM / 2 - 2);
        ctx.rotate((10 * Math.PI) / 180);
        ctx.drawImage(c1, -charmSize / 2, -charmSize / 2, charmSize, charmSize);
        ctx.restore();
      }
      ctx.restore();
    }

    const { data } = ctx.getImageData(0, 0, W, H);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, W, H, { palette, delay });
    canvas.width = 0;
    canvas.height = 0;
  }
  gif.finish();
  // Copy into a fresh ArrayBuffer so Blob sees an ArrayBuffer, not a
  // possibly-SharedArrayBuffer-backed Uint8Array (TS lib mismatch).
  const bytes = gif.bytes();
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return new Blob([buf], { type: "image/gif" });
}
