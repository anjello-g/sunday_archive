// Sunday Archive — preferences (localStorage only, small values).
//
// usePref reads a pref with useSyncExternalStore: the server snapshot is the
// fallback, so a pref read from localStorage can never cause a hydration
// mismatch; setPref notifies every reader.

import { useCallback, useSyncExternalStore } from "react";
import type { BackdropId } from "@/lib/backdrop";

const PREFIX = "sunday:";

export type BoothFilter = "none" | "warm" | "bw" | "film";

export interface Prefs {
  cameraMirrored: boolean;
  cameraCountdown: number; // seconds before each take (0 = off)
  cameraAutoShoot?: boolean; // DEPRECATED (old default was ON); superseded by cameraAutoSet
  cameraAutoSet: boolean; // opt-in: take the whole set from one shutter tap (default false)
  cameraPause: number; // seconds between takes in auto shoot
  soundOn: boolean; // tick each second + shutter click (default off)
  framingGuide: boolean; // face-oval guide in the booth (default on)
  cameraFilter: BoothFilter; // look chosen before shooting
  coachSeen: boolean; // the first-run "tap once · smile once" sticker
  // Camera quality (fix plan item 2): "standard" keeps the 720p preview /
  // 1600 px cap of today; "max" asks the camera for its largest size and
  // drops the cap (bigger, warmer, more storage per photo).
  cameraQuality: "standard" | "max";
  // Photo rotation (fix plan item 4): "auto" derives it from the screen
  // orientation; a fixed value is the escape hatch for an iPad that
  // delivers turned frames anyway.
  cameraRotation: "auto" | 0 | 90 | 180 | 270;
  // Phone-like framing (fix plan item 4, Reading B): crop a landscape frame
  // to a 3:4 portrait window first, so an iPad photo is framed like a phone
  // photo. Only offered with cameraQuality "max" (the window is small).
  phoneFraming: boolean;
  // Strip text (fix plan item 3): one footer line on every style. Off (the
  // default) means every style keeps its own words.
  footerTextOn: boolean;
  footerText: string; // up to 32 characters; {{date}} inserts today's date
  footerKeepDate: boolean; // keep the style's own date line (default on)
  kioskMode: boolean; // event mode: idle reset + hidden Projects/Settings
  lastLayoutId?: string;
  lastTemplateId?: string;
  // Backdrop colour picked in Select / Capture.
  backdrop?: BackdropId;
  // Laptop sync (Windows receiver on the same Wi-Fi). Off by default.
  localSyncEnabled: boolean;
  localSyncUrl: string; // receiver origin, https://<ip>:8765
  localSyncKey: string; // access key shown by the receiver
  // Display (full screen + zoom lock plan): "Start the booth" also enters
  // full screen; pinch/double-tap zoom is blocked (default on, a setting so
  // low-vision users can turn it off).
  fullscreenOnStart: boolean;
  zoomLock: boolean;
  // The Strip Wall (/projects). Off: finished strips are not kept; anything
  // already on the wall stays until deleted. Default on, so nothing changes
  // for current users.
  stripWallEnabled: boolean;
}

export function getPref<K extends keyof Prefs>(key: K, fallback: Prefs[K]): Prefs[K] {
  if (typeof window === "undefined") return fallback;
  try {
    const v = window.localStorage.getItem(PREFIX + key);
    if (v == null) return fallback;
    return JSON.parse(v) as Prefs[K];
  } catch {
    return fallback;
  }
}

const listeners = new Set<() => void>();

function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A pref as React state, hydration-safe. */
export function usePref<K extends keyof Prefs>(key: K, fallback: Prefs[K]): Prefs[K] {
  const getSnapshot = useCallback(() => getPref(key, fallback), [key, fallback]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  return useSyncExternalStore(subscribePrefs, getSnapshot, getServerSnapshot);
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    listeners.forEach((listener) => listener());
  } catch {
    // Quota errors are non-fatal for prefs.
  }
}
