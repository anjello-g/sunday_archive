"use client";

// Full screen (display plan, part 1). The Fullscreen API needs the webkit
// prefix on iPadOS Safari; iPhone Safari has none of it, so the button that
// uses this file hides itself there and Home shows the Add-to-Home-Screen
// card instead — an installed app runs full screen with no API at all.

import { useEffect, useState } from "react";

interface FsElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface FsDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

function fsElement(): FsElement {
  return document.documentElement as FsElement;
}

function fsDocument(): FsDocument {
  return document as FsDocument;
}

/** Full screen can be offered at all: the API exists on this browser. */
export function fullscreenSupported(): boolean {
  if (typeof document === "undefined") return false;
  const el = fsElement();
  return typeof el.requestFullscreen === "function" || typeof el.webkitRequestFullscreen === "function";
}

export function isFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const doc = fsDocument();
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/** The app already runs installed (Home Screen icon): it is full screen. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

export async function enterFullscreen(): Promise<void> {
  if (isFullscreen()) return;
  const el = fsElement();
  try {
    if (typeof el.requestFullscreen === "function") await el.requestFullscreen();
    else await el.webkitRequestFullscreen?.();
  } catch {
    // A browser may refuse (the gesture was spent, a dialog took over). The
    // button stays as the manual way in; nothing else changes.
  }
}

export async function exitFullscreen(): Promise<void> {
  if (!isFullscreen()) return;
  const doc = fsDocument();
  try {
    if (typeof doc.exitFullscreen === "function") await doc.exitFullscreen();
    else await doc.webkitExitFullscreen?.();
  } catch {
    // Refused is fine here too.
  }
}

export async function toggleFullscreen(): Promise<void> {
  if (isFullscreen()) await exitFullscreen();
  else await enterFullscreen();
}

/** True while the page is full screen; follows the browser's own changes too
 *  (the toolbar button, Esc, an orientation change) so the icon never lies. */
export function useFullscreen(): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const read = () => setActive(isFullscreen());
    read();
    document.addEventListener("fullscreenchange", read);
    document.addEventListener("webkitfullscreenchange", read);
    return () => {
      document.removeEventListener("fullscreenchange", read);
      document.removeEventListener("webkitfullscreenchange", read);
    };
  }, []);
  return active;
}
