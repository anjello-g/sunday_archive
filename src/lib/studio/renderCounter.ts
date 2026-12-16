// Sunday Archive — the render counter.
//
// A measurement aid for the battery work: how many times the strip was
// drawn. Open the studio with `?renders=1` and the count shows on screen —
// it must not move while a sticker is dragged, go up by one when it is
// let go, and stay still when nothing is touched.

declare global {
  interface Window {
    __studioRenders?: { count: number; lastAt: number };
  }
}

export function bumpRenderCounter(): void {
  if (typeof window === "undefined") return;
  const counter = (window.__studioRenders ??= { count: 0, lastAt: 0 });
  counter.count += 1;
  counter.lastAt = performance.now();
}

export function readRenderCounter(): number {
  return typeof window === "undefined" ? 0 : (window.__studioRenders?.count ?? 0);
}
