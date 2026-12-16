// Sunday Archive — backdrop colour.
//
// Brief: "Capture and strip preview let the person pick a backdrop: blue,
// blush, sun, mint, ink, paper. Persist in prefs."
//
// The choice is the colour the booth is painted around the camera window in
// Capture and the colour of the well behind the strip preview in Select. The
// camera films the room, so the app cannot paint a backdrop behind the person
// in the photo: the picked colour is the on-screen booth, not a photo effect.

import { useSyncExternalStore } from "react";
import { getPref, setPref } from "@/lib/storage/prefs";

export const BACKDROPS = [
  { id: "blue", label: "Blue" },
  { id: "blush", label: "Blush" },
  { id: "sun", label: "Sun" },
  { id: "mint", label: "Mint" },
  { id: "ink", label: "Ink" },
  { id: "paper", label: "Paper" },
] as const;

export type BackdropId = (typeof BACKDROPS)[number]["id"];

export const DEFAULT_BACKDROP: BackdropId = "blue";

const STORAGE_KEY = "sunday:backdrop";

function isBackdrop(value: unknown): value is BackdropId {
  return BACKDROPS.some((b) => b.id === value);
}

/** The swatch colour of each backdrop, as the picker shows it. */
export const BACKDROP_HEX: Record<BackdropId, string> = {
  blue: "#3A52E8",
  blush: "#FFC6D3",
  sun: "#FFD23F",
  mint: "#BFE3C8",
  ink: "#1B1A17",
  paper: "#F5F2EA",
};

/**
 * The colour the screen is painted for a backdrop, as a CSS value.
 *
 * `surface` is the screen behind the camera window in Capture. `well` is the
 * surface behind the strip preview in Select: blue is the brief's mist well,
 * paper the deeper paper so a paper strip still stands out.
 */
export const BACKDROP_SURFACE: Record<BackdropId, string> = {
  blue: "var(--c-blue)",
  blush: "var(--c-blush)",
  sun: "var(--c-sun)",
  mint: "var(--c-mint)",
  ink: "var(--c-ink)",
  paper: "var(--c-paper-deep)",
};

export const BACKDROP_WELL: Record<BackdropId, string> = {
  blue: "var(--c-mist)",
  blush: "var(--c-blush)",
  sun: "var(--c-sun)",
  mint: "var(--c-mint)",
  ink: "var(--c-ink)",
  paper: "var(--c-paper-deep)",
};

/** Ink reads on the light backdrops, paper on the ink one. */
export const BACKDROP_INK: Record<BackdropId, string> = {
  blue: "var(--c-paper)",
  blush: "var(--c-ink)",
  sun: "var(--c-ink)",
  mint: "var(--c-ink)",
  ink: "var(--c-paper)",
  paper: "var(--c-ink)",
};

export function getBackdrop(): BackdropId {
  const value = getPref("backdrop", DEFAULT_BACKDROP);
  return isBackdrop(value) ? value : DEFAULT_BACKDROP;
}

const listeners = new Set<() => void>();

export function setBackdrop(id: BackdropId): void {
  setPref("backdrop", id);
  listeners.forEach((notify) => notify());
}

/** The current backdrop, re-rendered when it changes (here or in another tab). */
export function useBackdrop(): BackdropId {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      const onStorage = (event: StorageEvent) => {
        if (event.key === STORAGE_KEY) notify();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(notify);
        window.removeEventListener("storage", onStorage);
      };
    },
    getBackdrop,
    () => DEFAULT_BACKDROP
  );
}
