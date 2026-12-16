"use client";

import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => undefined;

/**
 * False on the server and during hydration, true on every render after it.
 * For values only the browser knows (stored prefs, the clock): render a
 * stable placeholder until this turns true and React has nothing to mismatch.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false);
}
