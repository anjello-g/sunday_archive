"use client";

// Zoom lock (display plan, part 1), the half the viewport meta cannot do:
// iOS Safari ignores user-scalable=no, so the pinch is stopped here as well.
// Surfaces that own their multi-touch — the Studio canvas (.no-touch-scroll)
// and the press-and-hold picture — keep it: Studio's pinch-to-resize on
// stickers must survive. Desktop menu zoom and OS accessibility zoom cannot
// be blocked, so the honest promise is "mostly locked".

import { useEffect } from "react";
import { usePref } from "@/lib/storage/prefs";

/** Mounted once in the root layout, next to KioskController. */
export function DisplayController() {
  const zoomLock = usePref("zoomLock", true);

  useEffect(() => {
    if (!zoomLock) return;
    // iOS Safari pinch (gesturestart/gesturechange fire for its own pinch).
    const gesture = (e: Event) => e.preventDefault();
    // Two or more fingers anywhere else: page pinch zoom.
    const touchmove = (e: TouchEvent) => {
      if (e.touches.length < 2) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(".no-touch-scroll, .press-hold-picture")) return;
      e.preventDefault();
    };
    // Desktop: Ctrl+wheel is the trackpad pinch and Ctrl+wheel on a mouse.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    // Desktop: Ctrl/Cmd with +, -, = (unshifted +), _ (shifted -) and 0.
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (["+", "-", "=", "_", "0"].includes(e.key)) e.preventDefault();
    };
    document.addEventListener("gesturestart", gesture, { passive: false });
    document.addEventListener("gesturechange", gesture, { passive: false });
    document.addEventListener("touchmove", touchmove, { passive: false });
    document.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("gesturestart", gesture);
      document.removeEventListener("gesturechange", gesture);
      document.removeEventListener("touchmove", touchmove);
      document.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
    };
  }, [zoomLock]);

  return null;
}
