"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, FolderOpen, Settings } from "lucide-react";
import { BoothWall } from "@/components/home/BoothWall";
import { FullscreenButton } from "@/components/home/FullscreenButton";
import { Button } from "@/components/ui/Button";
import { IconLink } from "@/components/ui/IconLink";
import { useSessionStore } from "@/store/session";
import { usePref } from "@/lib/storage/prefs";
import { enterFullscreen, isStandalone } from "@/lib/display/fullscreen";
import { isIOS } from "@/lib/exporter/share";
import { useHydrated } from "@/lib/useHydrated";
import { clearDraft, loadDraft, restoreDraft, type Draft } from "@/lib/session/draft";

// Home: the blue booth curtain (brief, Home). The wordmark in Display XL on two
// lines, bleeding off the left edge; a wall of taped strips; a cloud-shaped
// paper edge along the bottom; one yellow pill into the booth; two icon
// buttons, Projects and Settings, top right. No navigation bar.
//
// If a previous visit left a draft in IndexedDB, a paper card offers to
// continue that strip. Starting a new visit clears the draft.

export default function HomePage() {
  const router = useRouter();
  const resetSession = useSessionStore((s) => s.resetSession);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Event mode: the wall and settings hide; a long-press on the wordmark
  // brings the staff links back for a few seconds.
  const kiosk = usePref("kioskMode", false);
  // Full screen (display plan): offered where the API exists, started from
  // the booth tap when the pref is on.
  const fullscreenOnStart = usePref("fullscreenOnStart", false);
  const hydrated = useHydrated();
  // iPhone Safari has no Fullscreen API: the button is hidden there and this
  // card says how to get full screen anyway (install the app).
  const iphoneCard = hydrated && isIOS() && !isStandalone();
  const [staffOpen, setStaffOpen] = useState(false);
  const pressTimer = useRef<number | null>(null);
  const staffTimer = useRef<number | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);

  const cancelPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
    pressOrigin.current = null;
  };
  const onWordmarkDown = (e: React.PointerEvent) => {
    if (!kiosk) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pressOrigin.current = { x: e.clientX, y: e.clientY };
    cancelPress();
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      pressOrigin.current = null;
      setStaffOpen(true);
      if (staffTimer.current !== null) window.clearTimeout(staffTimer.current);
      staffTimer.current = window.setTimeout(() => setStaffOpen(false), 6000);
    }, 700);
  };
  const onWordmarkMove = (e: React.PointerEvent) => {
    const o = pressOrigin.current;
    if (!o) return;
    if (Math.hypot(e.clientX - o.x, e.clientY - o.y) > 10) cancelPress();
  };

  useEffect(() => {
    let alive = true;
    loadDraft().then((d) => {
      if (alive && d) setDraft(d);
    });
    return () => {
      alive = false;
    };
  }, []);

  const onStart = () => {
    // Inside the tap: a browser only enters full screen from a user gesture.
    if (fullscreenOnStart) void enterFullscreen();
    resetSession();
    void clearDraft();
    router.push("/select");
  };

  const onContinue = async () => {
    if (!draft) return;
    if (fullscreenOnStart) void enterFullscreen(); // same gesture rule as Start
    await restoreDraft(draft);
    router.push(draft.shots.length >= draft.shootCount ? "/pick" : "/capture");
  };

  const draftDate = draft
    ? new Date(draft.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : "";

  return (
    <main className="screen screen-fixed booth-wall on-blue overflow-hidden">
      <BoothWall />

      {/* On a phone the wordmark starts below the two icon buttons, which share its top row. */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-start pt-[84px] md:pt-10 xl:pt-12">
        <span
          className="pointer-events-auto block select-none"
          onPointerDown={onWordmarkDown}
          onPointerMove={onWordmarkMove}
          onPointerUp={cancelPress}
          onPointerCancel={cancelPress}
        >
          <h1
            className="t-display-xl -ml-[0.06em] uppercase text-paper"
            // The wordmark is sized by width; a short landscape window also caps it by height.
            style={{ fontSize: "clamp(88px, min(17vw, 34vh), 240px)" }}
          >
            <span className="block">Sunday</span>
            <span className="block">Archive</span>
          </h1>
        </span>

        {/* .start-offset (globals.css): under the wordmark on a phone, further
            down on taller screens, out to the middle on the iPad in landscape,
            as in the wireframe. A landscape phone keeps the button on screen. */}
        <div className="start-offset pointer-events-auto">
          <span className="anim-breathe inline-flex">
            <Button onClick={onStart}>
              <Camera size={24} strokeWidth={1.75} aria-hidden />
              Start the booth
            </Button>
          </span>
          <p className="t-stamp mt-3 text-paper">four cuts, one little memory</p>
          {kiosk && (
            <p className="t-stamp mt-4 text-paper opacity-70">event mode · hold the wordmark for settings</p>
          )}
          {draft && (
            <button
              type="button"
              className="continue-card anim-rise mt-5"
              onClick={() => void onContinue()}
            >
              <span className="t-stamp">Continue your last strip</span>
              <span className="text-sm text-ink-soft">
                {draft.shots.length} {draft.shots.length === 1 ? "shot" : "shots"} · {draftDate}
              </span>
            </button>
          )}
          {iphoneCard && (
            <div className="home-note-card anim-rise mt-5" data-testid="a2hs-card">
              <span className="t-stamp">Full screen on iPhone</span>
              <span className="text-sm text-ink-soft">
                Safari cannot hide its own bars. In Safari: Share → Add to Home Screen, then open Sunday from the icon — it runs full screen.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* The paper cloud the booth stands on. */}
      <div aria-hidden className="cloud-edge absolute inset-x-0 bottom-0 z-10" />

      <header className="absolute right-5 top-5 z-20 flex gap-3 md:right-9 md:top-10 xl:right-12 xl:top-12">
        {!kiosk && (
          <>
            <FullscreenButton />
            <IconLink href="/projects" label="Strip Wall" icon={FolderOpen} />
            <IconLink href="/settings" label="Settings" icon={Settings} />
          </>
        )}
        {kiosk && staffOpen && (
          <div className="staff-card anim-rise flex items-center gap-3 rounded-card border-2 border-ink bg-paper p-2 pr-3 shadow-paper">
            <FullscreenButton />
            <IconLink href="/projects" label="Strip Wall" icon={FolderOpen} />
            <IconLink href="/settings" label="Settings" icon={Settings} />
          </div>
        )}
      </header>
    </main>
  );
}
