// WCAG 2.x contrast helpers for the palette (used by the UI kit page and by
// checks that need to prove a text colour passes 4.5:1 on its background).

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio between two #RRGGBB colours (always >= 1). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text passes the WCAG AA minimum for body text. */
export function passesAA(foreground: string, background: string, minimum = 4.5): boolean {
  return contrastRatio(foreground, background) >= minimum;
}

export const PALETTE = {
  paper: "#F5F2EA",
  paperDeep: "#ECE7DA",
  ink: "#1B1A17",
  inkSoft: "#55514A",
  blue: "#3A52E8",
  mist: "#D9E0FF",
  sun: "#FFD23F",
  blush: "#FFC6D3",
  tomato: "#F2553D",
  mint: "#BFE3C8",
  white: "#FFFFFF",
} as const;

export type PaletteName = keyof typeof PALETTE;
