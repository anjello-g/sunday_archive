"use client";

// Event / kiosk mode (plan #7). On the booth floor nobody should drive the
// app: after 60 s with no pointer, key or scroll the session resets and the
// booth goes back to Home. The Projects wall and Settings stay reachable for
// staff through a long-press on the Home wordmark (see app/page.tsx).

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { usePref } from "@/lib/storage/prefs";
import { useSessionStore } from "@/store/session";
import { clearDraft } from "@/lib/session/draft";

const IDLE_MS = 60_000;

/** Mounted once in the root layout; does the idle reset when mode is on. */
export function KioskController() {
  const kiosk = usePref("kioskMode", false);
  const pathname = usePathname();
  const router = useRouter();
  const last = useRef(0);

  useEffect(() => {
    last.current = Date.now();
    const bump = () => {
      last.current = Date.now();
    };
    const events = ["pointerdown", "pointermove", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = window.setInterval(() => {
      if (!kiosk) return;
      if (pathname === "/") return;
      if (Date.now() - last.current < IDLE_MS) return;
      useSessionStore.getState().resetSession();
      void clearDraft();
      last.current = Date.now();
      router.push("/");
    }, 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(timer);
    };
  }, [kiosk, pathname, router]);

  return null;
}
