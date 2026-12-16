// Sunday Archive — renderer assets: the image cache and the brand fonts.
// Fonts load before a strip draws (awaitFonts), so a strip never renders in a
// fallback face and preview stays identical to export.

import type { AnyElement } from "@/types";

const ASSET_BASE = "/assets";

// In-memory cache of sticker/frill images so we don't refetch every frame.
export const imageCache = new Map<string, HTMLImageElement>();

export function loadAssetImage(path: string): HTMLImageElement {
  const cached = imageCache.get(path);
  if (cached) return cached;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = `${ASSET_BASE}/${path}`;
  imageCache.set(path, img);
  return img;
}

// Fonts the renderer can ask for. Templates name a role ("Fraunces",
// "Instrument Sans", "Gaegu", "DM Mono"); the CSS stack that answers it is
// resolved here, once, so preview and export always set the same ctx.font.
// "Fraunces Soft" is Fraunces at SOFT 100 (declared in globals.css); canvas
// has no font-variation-settings of its own.
const FONT_STACKS: Record<string, string> = {
  "Fraunces": '"Fraunces Soft", "Fraunces Variable", Georgia, serif',
  "Instrument Sans": '"Instrument Sans Variable", system-ui, sans-serif',
  "Gaegu": '"Gaegu", "Instrument Sans Variable", system-ui, sans-serif',
  "DM Mono": '"DM Mono", ui-monospace, monospace',
};

// Templates written before the redesign name the retired families. They still
// render, in the font that replaced them.
const RETIRED_FONTS: Record<string, string> = {
  "Caveat": "Gaegu",
  "Playfair Display": "Fraunces",
  Manrope: "Instrument Sans",
};

function resolveFontName(name?: string): string {
  if (!name) return "Instrument Sans";
  return RETIRED_FONTS[name] ?? name;
}

export function getCSSFont(name?: string): string {
  const key = resolveFontName(name);
  return FONT_STACKS[key] ?? `"${name}", sans-serif`;
}

// The standard kit: every family, style and weight the UI and a default strip
// use. `document.fonts.load` is given sample text so the right subsets load.
const FONT_KIT: Array<[font: string, text: string]> = [
  ['800 80px "Fraunces Soft"', "Sunday Archive 0123"],
  ['italic 700 80px "Fraunces Soft"', "Sunday Archive 0123"],
  ['400 17px "Instrument Sans Variable"', "Sunday Archive 0123"],
  ['600 17px "Instrument Sans Variable"', "Sunday Archive 0123"],
  ['700 17px "Instrument Sans Variable"', "Sunday Archive 0123"],
  ['400 40px "Gaegu"', "Sunday Archive 일요일"],
  ['700 40px "Gaegu"', "Sunday Archive 일요일"],
  ['500 12px "DM Mono"', "SUN 12.14.26"],
];

// Every font a set of elements will draw: (font shorthand, the text itself).
// Passing the real text matters for Gaegu, whose Hangul subsets load on demand.
export function fontUsesFor(elements: readonly AnyElement[] | undefined): Array<[string, string]> {
  const uses: Array<[string, string]> = [];
  for (const el of elements ?? []) {
    if (el.type !== "text" || el.visible === false) continue;
    const style = el.fontStyle ? `${el.fontStyle} ` : "";
    const weight = el.fontWeight ?? 500;
    uses.push([
      `${style}${weight} 80px ${getCSSFont(el.fontFamily)}`,
      expandDateTokens(el.text || ""),
    ]);
  }
  return uses;
}

// Wait until every font that is about to be drawn is loaded, so a strip never
// renders in a fallback while the real face is still downloading (which would
// make preview differ from export). With no elements the standard kit loads.
// A font that fails to load is not fatal: the text falls back to a system face.
export async function awaitFonts(elements?: readonly AnyElement[]): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const fontSet = (document as unknown as { fonts: FontFaceSet }).fonts;
  const uses = elements ? fontUsesFor(elements) : FONT_KIT;
  try {
    await Promise.all(uses.map(([font, text]) => fontSet.load(font, text).catch(() => [])));
    await fontSet.ready;
  } catch {
    // Fall through: drawing continues with whatever is available.
  }
}

export function awaitImage(img: HTMLImageElement): Promise<void> {
  // Already loaded — resolve immediately.
  if (img.complete && img.naturalWidth > 0) return Promise.resolve();
  // Use addEventListener so multiple callers can await the same image
  // without overwriting each other's handlers (which img.onload = ... would).
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      img.removeEventListener("load", done);
      img.removeEventListener("error", done);
      resolve();
    };
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  });
}

// Replace {{date}} tokens in text with today's date formatted as MM.DD.YY.
// Also supports {{date:FORMAT}} where FORMAT can be:
//   {{date:MM.DD.YY}}  → 12.14.26
//   {{date:DD.MM.YY}}  → 14.12.26
//   {{date:MM . DD . YY}} → 12 . 14 . 26 (with spaces)
//   {{date:long}}      → December 14, 2026
export function expandDateTokens(text: string): string {
  if (!text || !text.includes("{{date")) return text;
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const yy = String(now.getFullYear()).slice(-2);
  const monthNames = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  const monthLong = monthNames[now.getMonth()];
  const dayLong = now.getDate();
  const yearFull = now.getFullYear();

  // {{date}} with no format → MM.DD.YY
  let result = text.replace(/\{\{date\}\}/g, `${mm}.${dd}.${yy}`);

  // {{date:FORMAT}} → custom format
  result = result.replace(/\{\{date:([^}]+)\}\}/g, (_, fmt: string) => {
    return fmt
      .replace(/MM/g, mm)
      .replace(/DD/g, dd)
      .replace(/YY/g, yy)
      .replace(/YYYY/g, String(yearFull))
      .replace(/MonthLong/g, monthLong)
      .replace(/DayLong/g, String(dayLong));
  });

  // {{date:long}} → "December 14, 2026"
  result = result.replace(/\{\{date:long\}\}/g, `${monthLong} ${dayLong}, ${yearFull}`);

  return result;
}
