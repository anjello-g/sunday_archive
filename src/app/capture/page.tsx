"use client";

// Capture v2: ONE TAP = ONE PHOTO. The booth is painted in the chosen backdrop
// colour (blue/blush/sun/mint/ink/paper, picked here or in Select — it
// persists). The camera window keeps the chosen shape's cut ratio (4:3 by
// default) — the same crop the strip uses — with
// viewfinder corners and an optional face-oval guide. Tapping the shutter
// starts the timer (3 / 5 / 10 s, cycled from the pill beside it); the yellow
// ring drains around the button over the whole wait, the orb counts 3 → 2 → 1
// (the last second runs tomato), and the photo is taken at zero. Tap again to
// cancel: nothing is taken. Auto set is opt-in (settings, default OFF) and
// shoots the rest of the set with a pause between takes.
//
// The strip on the right fills as shots drop in; a ↻ on a filled slot retakes
// just that photo. Leaving by any route ends a running timer; a visit with shots
// asks before it leaves. Sounds, framing guide and the booth look persist as
// prefs, and every photo is cropped to the shape's ratio (centred) before it
// is saved.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RotateCcw, Settings, SwitchCamera, X } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Button } from "@/components/ui/Button";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { SlotStrip } from "@/components/capture/SlotStrip";
import { CountdownOrb } from "@/components/capture/CountdownOrb";
import { ShutterButton } from "@/components/capture/ShutterButton";
import { TimerPill } from "@/components/capture/TimerPill";
import { BackdropPicker } from "@/components/select/BackdropPicker";
import { flyThumb } from "@/lib/capture/flyThumb";
import { blobToImage, captureShot, rotationForShot, useCamera } from "@/lib/capture/useCamera";
import { raiseForVisit, waitForVideoWidth } from "@/lib/capture/lowPowerCamera";
import { blobLuma, sampleLuma, waitForStable } from "@/lib/capture/exposure";
import { FILTERS, cssFilter } from "@/lib/capture/filters";
import { playShutterClick, playTick } from "@/lib/capture/sound";
import { BACKDROP_INK, BACKDROP_SURFACE, useBackdrop } from "@/lib/backdrop";
import { useHydrated } from "@/lib/useHydrated";
import { getPref, setPref, usePref } from "@/lib/storage/prefs";
import { getGridForLayout, getShapeRatio } from "@/lib/layouts";
import { useRequiredCuts, useSessionStore } from "@/store/session";
import { useDraftAutosave } from "@/lib/session/draft";

const SHOT_OPTIONS = [1, 2, 3, 4, 6, 8];
const COUNTDOWN_OPTIONS = [3, 5, 10, 0];
const PAUSE_OPTIONS = [1, 3, 5, 10];

// Dark-frame guard (fix plan item 1): a shot under 40 luma when the preview
// was at least 40 levels brighter a moment before was probably grabbed inside
// a camera resize — take it again. At most twice; a dark room stays dark.
const DARK_SHOT_LUMA = 40;
const DARK_PREVIEW_GAP = 40;

// Pose prompts for the countdown chip (style plan research: the poses people
// actually pull in four-cut booths). One per countdown, rotating with the
// shots already taken.
const POSES = [
  "finger heart",
  "peace sign",
  "cheek rest",
  "side hug",
  "double V-sign",
  "big smile",
  "jump shot",
  "jaw drop",
];

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** A settings row: label + description on the left, chips on the right. */
function SettingRow({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-dotted border-ink/25 py-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-xs text-ink-soft">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export default function CapturePage() {
  const router = useRouter();
  const cuts = useRequiredCuts();
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const shots = useSessionStore((s) => s.shots);
  const shootCount = useSessionStore((s) => s.shootCount);
  const retakeSlot = useSessionStore((s) => s.retakeSlot);
  const setShootPlan = useSessionStore((s) => s.setShootPlan);
  useDraftAutosave();
  // The strip's real grid and the cut ratio of the chosen shape.
  const grid = getGridForLayout(layoutId);
  const shapeRatio = getShapeRatio(shapeId);

  const countdownSeconds = usePref("cameraCountdown", 3);
  const pauseSeconds = usePref("cameraPause", 1);
  // Defaults: auto set OFF (one tap = one photo), 3 s timer, 1 s pause.
  const autoShoot = usePref("cameraAutoSet", false);
  const soundOn = usePref("soundOn", false);
  const framingGuide = usePref("framingGuide", true);
  const filter = usePref("cameraFilter", "none");
  const mirrored = usePref("cameraMirrored", true);
  const kiosk = usePref("kioskMode", false);
  // Camera quality / rotation / framing (fix plan items 2 and 4).
  const cameraQuality = usePref("cameraQuality", "standard");
  const cameraRotation = usePref("cameraRotation", "auto");
  const phoneFraming = usePref("phoneFraming", false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const backdrop = useBackdrop();
  // Prefs read during hydration can differ from the server snapshot, so any
  // prefs-driven chrome (the "auto" chip, the coach mark) waits until the page
  // has hydrated.
  const mounted = useHydrated();
  // Until hydrated, render the server's fallbacks so the tree matches.
  const showCountdown = mounted ? countdownSeconds : 3;
  const showMirror = mounted ? mirrored : true;
  const showFilter = mounted ? filter : "none";
  const showFraming = mounted ? framingGuide : true;
  const showBackdrop = mounted ? backdrop : "blue";
  const showQuality = mounted ? cameraQuality : "standard";
  const showPhoneFraming = mounted ? phoneFraming : false;
  // The ?debug=1 panel (fix plan items 1 and 4): brightness, sizes and the
  // screen orientation, for the on-device measurement pass.
  const debugOn = mounted && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");
  // The first-run coach mark lives until the first shot of the visit.
  const coachOpen = mounted && !getPref("coachSeen", false) && shots.length === 0;

  const cam = useCamera({ mirror: showMirror, quality: showQuality, aspectRatio: shapeRatio });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "counting" | "shooting">("idle");
  const [count, setCount] = useState(countdownSeconds);
  // Pose suggestions (style plan, "a small pose chip during the countdown"):
  // one per countdown, rotating with the shots already taken.
  const [pose, setPose] = useState<string | null>(null);
  // Auto set: one tap runs the whole set; the shutter doubles as Stop.
  const [running, setRunning] = useState(false);
  const [pauseLeft, setPauseLeft] = useState(0);
  // Bumped on every cancel / new run so a stale loop can never take a photo.
  const runRef = useRef(0);
  // Restarts the shutter's timer ring on each new countdown.
  const [ringKey, setRingKey] = useState(0);
  // How many shots existed when this visit to the booth began. The
  // auto-advance only fires for shots taken NOW — otherwise re-entering the
  // booth with a complete set (e.g. from Pick) bounces straight back.
  const shotsAtMount = useRef(shots.length);

  // A layout of N cuts needs at least N shots, or Pick would complain.
  useEffect(() => {
    if (shotsAtMount.current === 0 && shootCount < cuts) {
      useSessionStore.getState().setShootPlan(cuts);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuts]);

  // The booth asks for the camera as soon as it opens.
  useEffect(() => {
    if (cam.status === "idle") void cam.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => cam.stop, [cam.stop]);

  // Leaving the booth by ANY route (X, browser back, swipe) ends a running
  // timer: bumping the run id stops the loop before it can take a photo.
  useEffect(
    () => () => {
      runRef.current += 1;
    },
    []
  );

  // Attach the stream to the video element when it arrives.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (cam.stream) {
      v.srcObject = cam.stream;
      v.play().catch(() => {});
    } else {
      v.srcObject = null;
    }
  }, [cam.stream]);

  // Warm-up gate (fix plan item 1): the shutter waits for the camera's
  // exposure to settle after a (re)start — usually a second or two, never an
  // error state. Without it the first shot of a visit is the one taken on a
  // camera that has just begun converging. The cleanup marks the next stream
  // cold again.
  const [warmedUp, setWarmedUp] = useState(false);
  useEffect(() => {
    if (!cam.stream) return;
    let alive = true;
    const v = videoRef.current;
    if (!v) return;
    void waitForStable(v).then(() => {
      if (alive) setWarmedUp(true);
    });
    return () => {
      alive = false;
      setWarmedUp(false);
    };
  }, [cam.stream]);

  // A slow sample of the preview brightness: the ?debug=1 panel shows it and
  // the dark-frame guard compares the shot against it.
  const previewLumaRef = useRef<number | null>(null);
  const [previewLuma, setPreviewLuma] = useState<number | null>(null);
  const [lastShotLuma, setLastShotLuma] = useState<number | null>(null);
  useEffect(() => {
    if (!cam.stream) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      previewLumaRef.current = sampleLuma(v);
      setPreviewLuma(previewLumaRef.current);
    }, 500);
    return () => window.clearInterval(id);
  }, [cam.stream]);

  // The frames' size (for the phone-like framing preview and the debug
  // panel) and how often the camera was resized.
  const [videoSize, setVideoSize] = useState({ w: 0, h: 0 });
  const [resizeCount, setResizeCount] = useState(0);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    let last = { w: v.videoWidth, h: v.videoHeight };
    setVideoSize(last);
    const onResize = () => {
      const now = { w: v.videoWidth, h: v.videoHeight };
      if (now.w === last.w && now.h === last.h) return;
      last = now;
      setVideoSize(now);
      setResizeCount((c) => c + 1);
    };
    v.addEventListener("resize", onResize);
    return () => v.removeEventListener("resize", onResize);
  }, [cam.stream]);

  // The screen orientation, kept current so turning the iPad mid-session
  // never mixes sideways and upright photos in one strip (fix plan item 4).
  const [orientation, setOrientation] = useState<{ type: string; angle: number }>({ type: "", angle: 0 });
  useEffect(() => {
    const read = () =>
      setOrientation({
        type: screen.orientation?.type ?? "",
        angle: screen.orientation?.angle ?? 0,
      });
    read();
    screen.orientation?.addEventListener("change", read);
    window.addEventListener("orientationchange", read);
    return () => {
      screen.orientation?.removeEventListener("change", read);
      window.removeEventListener("orientationchange", read);
    };
  }, []);

  // A quality change while the camera is live stops the shared stream and
  // starts it again at the new size (fix plan item 2).
  const lastQuality = useRef<string | null>(null);
  useEffect(() => {
    if (!mounted) return;
    if (lastQuality.current == null) {
      lastQuality.current = cameraQuality;
      return;
    }
    if (lastQuality.current === cameraQuality) return;
    lastQuality.current = cameraQuality;
    if (cam.status === "granted") void cam.restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the live camera is read on purpose; only a quality change restarts it
  }, [mounted, cameraQuality, cam.status, cam.restart]);

  const flash = () => {
    const el = flashRef.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.opacity = "0.95";
    requestAnimationFrame(() => {
      el.style.transition = "opacity 160ms ease-out";
      el.style.opacity = "0";
    });
  };

  // One take: warm-up, timer, flash, capture, and the shot drops into its
  // slot. Resolves "cancelled" if the person cancelled during the timer,
  // "pick" if this was a retake asked for from Pick, and "ok" otherwise.
  //
  // The still is a camera photo where the browser can take one (Chrome), and
  // otherwise a frame of the preview. The camera is raised ONCE for the visit
  // (not per shot — the resize restarted iOS's exposure and darkened the
  // first photo); it goes back to 720p when the person leaves the booth. The
  // prefs are read at the moment of the shot so a change mid-session applies
  // to the very next photo.
  const takeOne = useCallback(
    async (v: HTMLVideoElement, runId: number): Promise<"ok" | "cancelled" | "pick"> => {
      setRingKey((k) => k + 1);
      const track = cam.stream?.getVideoTracks()[0];
      const quality = getPref("cameraQuality", "standard");
      if (!cam.canTakeStill && quality === "standard" && track && track.readyState === "live") {
        await raiseForVisit(track);
        // Frames bigger than the preview take a moment to arrive; a camera
        // that cannot go higher stays at its size until the wait gives up.
        await waitForVideoWidth(v, 1920, 600);
      }
      try {
        // The pose chip for this countdown: the next prompt in the list,
        // wherever the session happens to be.
        setPose(POSES[useSessionStore.getState().shots.length % POSES.length]);
        for (let n = countdownSeconds; n > 0; n--) {
          setCount(n);
          if (soundOn) playTick(n === 1);
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate?.(n === 1 ? 24 : 8);
          }
          await sleep(1000);
          if (runRef.current !== runId) return "cancelled";
        }
        // The exposure can still be settling after the countdown (a resize,
        // a light change): give it up to 1.5 s to hold still.
        await waitForStable(v, { minMs: 0, timeoutMs: 1500 });
        if (runRef.current !== runId) return "cancelled";
        setPhase("shooting");
        flash();
        if (soundOn) playShutterClick();
        const shotOpts = {
          mirror: showMirror,
          filter: showFilter,
          ratio: shapeRatio,
          rotation: rotationForShot(v.videoWidth, v.videoHeight, getPref("cameraRotation", "auto")),
          phoneFraming: getPref("phoneFraming", false),
          quality,
        };
        let blob = await captureShot(v, track, shotOpts);
        // Dark-frame guard: a shot much darker than the preview was a moment
        // before was probably grabbed inside a resize — take another, at
        // most twice. A genuinely dark room is stable and stays dark.
        for (let retry = 0; retry < 2; retry++) {
          const shotLuma = await blobLuma(blob);
          setLastShotLuma(shotLuma);
          const before = previewLumaRef.current;
          if (shotLuma == null || shotLuma >= DARK_SHOT_LUMA || before == null || before < shotLuma + DARK_PREVIEW_GAP) break;
          await sleep(400);
          if (runRef.current !== runId) return "cancelled";
          blob = await captureShot(v, track, shotOpts);
        }
        const img = await blobToImage(blob);
        const store = useSessionStore.getState();
        const retake = store.retakeSlot;
        const targetIndex = retake !== null && retake < store.shots.length ? retake : store.shots.length;
        const slotEl = document.querySelector(
          `[aria-label^="Strip slots"] [data-slot-index="${targetIndex}"]`
        ) as HTMLElement | undefined;
        await flyThumb(v, slotEl ?? null, img.src);
        if (runRef.current !== runId) return "cancelled";
        const photo = { img, width: img.naturalWidth, height: img.naturalHeight, blob };
        const fromPick = store.retakeFrom === "pick";
        if (retake !== null && retake < store.shots.length) {
          store.replaceShot(retake, photo);
        } else {
          store.pushShot(photo);
        }
        store.setRetakeSlot(null, null);
        if (!getPref("coachSeen", false)) setPref("coachSeen", true);
        return fromPick ? "pick" : "ok";
      } finally {
        // The raised size stays for the visit; leaving the booth restores it.
      }
    },
    [cam.stream, cam.canTakeStill, countdownSeconds, showFilter, showMirror, soundOn, shapeRatio]
  );

  const resetRun = useCallback(() => {
    setPauseLeft(0);
    setCount(countdownSeconds);
    setPhase("idle");
    setRunning(false);
  }, [countdownSeconds]);

  // Cancel: ends the timer (or the auto set) at once; no photo is taken.
  const cancelRun = useCallback(() => {
    runRef.current += 1;
    resetRun();
  }, [resetRun]);

  const onShutter = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !cam.stream || cam.status !== "granted") return;
    // While the timer or an auto set is running, the shutter is Cancel / Stop.
    if (running || phase === "counting") {
      cancelRun();
      return;
    }
    if (phase !== "idle") return;
    const runId = ++runRef.current;
    // A retake is always a single photo, whatever the auto-set pref says.
    const all = autoShoot && useSessionStore.getState().retakeSlot === null;
    setPhase("counting");
    setRunning(all);
    try {
      for (;;) {
        const taken = await takeOne(v, runId);
        if (taken === "cancelled" || runRef.current !== runId) return; // cancelRun already reset the UI
        if (taken === "pick") {
          resetRun();
          router.push("/pick");
          return;
        }
        const store = useSessionStore.getState();
        // Manual mode (default): one tap = one photo. Auto set is opt-in.
        if (!all || store.shots.length >= store.shootCount) break;
        // Pause between takes: time to re-pose.
        setPhase("shooting");
        for (let p = pauseSeconds; p > 0; p--) {
          setPauseLeft(p);
          await sleep(1000);
          if (runRef.current !== runId) return;
        }
        setPauseLeft(0);
        setPhase("counting");
        setCount(countdownSeconds);
      }
    } catch {
      // A failed frame is skipped; the person just shoots again.
    }
    if (runRef.current === runId) resetRun();
  }, [autoShoot, cam.status, cam.stream, cancelRun, countdownSeconds, pauseSeconds, phase, resetRun, router, running, takeOne]);

  // Retake one slot: the timer runs for that photo and replaces it in place.
  const beginRetake = useCallback(
    (slot: number) => {
      if (phase !== "idle" || running || slot < 0 || slot >= shots.length) return;
      useSessionStore.getState().setRetakeSlot(slot, "capture");
      void onShutter();
    },
    [onShutter, phase, running, shots.length]
  );

  // All shots taken NOW: on to picking the ones for the strip. Shots that
  // were already in the reel when the booth opened don't count, so Pick's
  // "back to capture" can't bounce straight back here.
  useEffect(() => {
    if (shots.length >= shootCount && shots.length > shotsAtMount.current) {
      router.push("/pick");
    }
  }, [shots.length, shootCount, router]);

  // The strip on the right fills in shot order.
  const slots = Array.from({ length: cuts }, (_, i) => shots[i] ?? null);

  const requestLeave = () => {
    cancelRun();
    useSessionStore.getState().setRetakeSlot(null, null);
    if (shots.length > 0) {
      setLeaveOpen(true);
      return;
    }
    router.push("/select");
  };

  const confirmLeave = () => {
    setLeaveOpen(false);
    useSessionStore.getState().setRetakeSlot(null, null);
    router.push("/select");
  };

  if (cam.status === "denied" || cam.status === "unavailable" || cam.status === "busy") {
    return (
      <main className="screen screen-fixed grid place-items-center bg-white px-6 text-ink">
        <div className="flex max-w-sm flex-col items-center gap-4 text-center">
          <AlertTriangle size={48} aria-hidden />
          <p className="t-h2">Camera unavailable</p>
          <p className="t-body text-ink-soft">{cam.error}</p>
          <div className="mt-2 flex gap-2">
            <Button variant="secondary" onClick={() => void cam.start()}>
              Try again
            </Button>
            <Button variant="ghost" onClick={() => router.push("/select")}>
              Back
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const hint =
    retakeSlot !== null
      ? `retaking slot ${retakeSlot + 1} · tap the shutter`
      : !warmedUp
        ? "warming up…"
        : countdownSeconds > 0
          ? `tap the shutter · ${countdownSeconds}s timer`
          : "tap the shutter";
  const shownHint = mounted ? hint : "tap the shutter";

  return (
    <main
      className="screen screen-fixed booth-pinstripes overflow-hidden text-ink transition-colors duration-300"
      style={{ background: BACKDROP_SURFACE[showBackdrop], color: BACKDROP_INK[showBackdrop] }}
      data-kiosk={kiosk ? "true" : "false"}
    >
      {/* The flash covers the whole booth for 160 ms: warm white, soft vignette. */}
      <div
        ref={flashRef}
        aria-hidden
        className="booth-flash pointer-events-none fixed inset-0 z-50"
        style={{ opacity: 0 }}
      />

      <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-5 pt-4 md:px-9 xl:px-12">
        <IconButton icon={X} label="Leave the booth" variant="paper" onClick={requestLeave} />
        <span className="t-stamp flex items-center gap-2" aria-live="polite">
          <span key={shots.length} className="anim-pop inline-flex">
            {shots.length} of {shootCount}
          </span>
          {mounted && autoShoot && (
            <span className="rounded-full border border-current px-1.5 leading-5">auto set</span>
          )}
          {retakeSlot !== null && (
            <span className="rounded-full border border-current px-1.5 leading-5">
              retake {retakeSlot + 1}
            </span>
          )}
        </span>
        <div className="flex items-center gap-2">
          {cam.devices.length > 1 && (
            <IconButton
              icon={SwitchCamera}
              label="Switch camera"
              variant="paper"
              onClick={() => void cam.switchCamera()}
            />
          )}
          <IconButton
            icon={Settings}
            label="Shooting settings"
            variant="paper"
            onClick={() => setSettingsOpen(true)}
          />
        </div>
      </header>

      {/* Shooting settings: auto set, timer, pause, sound, framing, look. */}
      <BottomSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Shooting settings"
        label="Booth settings"
      >
        <div className="flex flex-col">
          <SettingRow title="Auto set" hint="Off: each tap starts the timer for one photo. On: one tap shoots the whole set.">
            {[
              [true, "On"],
              [false, "Off"],
            ].map(([value, label]) => (
              <button
                key={String(label)}
                type="button"
                className={`chip h-9 ${autoShoot === value ? "chip-sun" : ""}`}
                aria-pressed={autoShoot === value}
                onClick={() => {
                  setPref("cameraAutoSet", value as boolean);
                }}
              >
                {label}
              </button>
            ))}
          </SettingRow>
          <SettingRow title="Timer" hint="Seconds between the tap and the photo.">
            {COUNTDOWN_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                className={`chip h-9 ${countdownSeconds === n ? "chip-sun" : ""}`}
                aria-pressed={countdownSeconds === n}
                onClick={() => {
                  setCount(n);
                  setPref("cameraCountdown", n);
                }}
              >
                {n === 0 ? "Off" : `${n}s`}
              </button>
            ))}
          </SettingRow>
          <SettingRow title="Pause between takes" hint="Breathing room after each shot (auto set only).">
            {PAUSE_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                className={`chip h-9 ${pauseSeconds === n ? "chip-sun" : ""}`}
                aria-pressed={pauseSeconds === n}
                onClick={() => {
                  setPref("cameraPause", n);
                }}
              >
                {n}s
              </button>
            ))}
          </SettingRow>
          <SettingRow title="Tick sound" hint="A soft tick each second, click on the photo.">
            {[
              [true, "On"],
              [false, "Off"],
            ].map(([value, label]) => (
              <button
                key={String(label)}
                type="button"
                className={`chip h-9 ${soundOn === value ? "chip-sun" : ""}`}
                aria-pressed={soundOn === value}
                onClick={() => {
                  setPref("soundOn", value as boolean);
                }}
              >
                {label}
              </button>
            ))}
          </SettingRow>
          <SettingRow title="Framing guide" hint="Faint face oval so everyone fits the crop.">
            {[
              [true, "On"],
              [false, "Off"],
            ].map(([value, label]) => (
              <button
                key={String(label)}
                type="button"
                className={`chip h-9 ${framingGuide === value ? "chip-sun" : ""}`}
                aria-pressed={framingGuide === value}
                onClick={() => {
                  setPref("framingGuide", value as boolean);
                }}
              >
                {label}
              </button>
            ))}
          </SettingRow>
          <SettingRow title="Look" hint="Chosen before shooting; baked into the photo.">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip h-9 ${filter === f.id ? "chip-sun" : ""}`}
                aria-pressed={filter === f.id}
                onClick={() => {
                  setPref("cameraFilter", f.id);
                }}
              >
                {f.label}
              </button>
            ))}
          </SettingRow>
          <SettingRow
            title="Camera quality"
            hint="Sharper photos from the camera's largest size. The device runs warmer, uses more battery, and each photo takes more storage — a strip can hold 10–20 MB on the Strip Wall (it can be turned off in Settings)."
          >
            {(["standard", "max"] as const).map((q) => (
              <button
                key={q}
                type="button"
                className={`chip h-9 ${cameraQuality === q ? "chip-sun" : ""}`}
                aria-pressed={cameraQuality === q}
                onClick={() => {
                  setPref("cameraQuality", q);
                }}
              >
                {q === "standard" ? "Standard" : "Maximum"}
              </button>
            ))}
          </SettingRow>
          {showQuality === "max" && (
            <>
              <p className="t-stamp text-ink-soft" data-testid="camera-live-size">
                {typeof cam.settings.width === "number" && typeof cam.settings.height === "number" && cam.settings.width > 0
                  ? `Camera is giving ${cam.settings.width}x${cam.settings.height} (${((cam.settings.width * cam.settings.height) / 1e6).toFixed(1)} MP)`
                  : "Camera size…"}
              </p>
              <SettingRow title="Phone-like framing" hint="Crop the wide iPad view to a phone-photo window. Only with Maximum quality; the saved photo is smaller.">
                {[
                  [true, "On"],
                  [false, "Off"],
                ].map(([value, label]) => (
                  <button
                    key={String(label)}
                    type="button"
                    className={`chip h-9 ${phoneFraming === value ? "chip-sun" : ""}`}
                    aria-pressed={phoneFraming === value}
                    onClick={() => {
                      setPref("phoneFraming", value as boolean);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </SettingRow>
            </>
          )}
          <SettingRow title="Photo rotation" hint="Photos come out turned on this iPad? Set the quarter-turn by hand.">
            {(["auto", 0, 90, 180, 270] as const).map((r) => (
              <button
                key={String(r)}
                type="button"
                className={`chip h-9 ${cameraRotation === r ? "chip-sun" : ""}`}
                aria-pressed={cameraRotation === r}
                onClick={() => {
                  setPref("cameraRotation", r);
                }}
              >
                {r === "auto" ? "Auto" : `${r}°`}
              </button>
            ))}
          </SettingRow>
          <div className="border-t border-dotted border-ink/25 pt-3">
            <BackdropPicker />
          </div>
          <p className="t-stamp mt-2 text-ink-soft">
            Off (default): one tap starts the timer for one photo. On: one tap shoots the whole set, with the pause between takes.
          </p>
        </div>
      </BottomSheet>

      {/* Leaving with shots in the reel: confirm before going anywhere. */}
      <BottomSheet
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Leave the booth?"
        label="Your shots are safe"
      >
        <p className="t-body text-ink-soft">
          {shots.length} {shots.length === 1 ? "shot is" : "shots are"} still in the reel from this
          visit. You can come back and pick them — nothing is lost.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={() => setLeaveOpen(false)}>Keep shooting</Button>
          <Button variant="secondary" onClick={confirmLeave}>
            Leave
          </Button>
        </div>
      </BottomSheet>

      {/* The backdrop colour paints the booth around the camera window. The
          bottom padding reserves the whole control stack (hint, chips, shutter
          — about 210 px), so the controls never paint over the bezel. The stage
          is a size container: the camera window below fits its shape's exact
          ratio inside the column in BOTH dimensions, and the strip's width is
          capped by the stage height (--strip-* vars), so nothing overlaps the
          header or the controls on any window. */}
      <div
        className="booth-stage flex h-full items-stretch justify-center gap-4 px-5 pb-52 pt-16 md:gap-6 md:px-9 xl:px-12"
        style={
          {
            "--strip-fit-k": String((grid.cols * shapeRatio) / grid.rows),
            "--strip-cols": String(grid.cols),
            "--strip-rows": String(grid.rows),
          } as CSSProperties
        }
      >
        {/* Camera window: ink bezel, the cut ratio of the chosen shape (4:3
            like a photo booth by default — the same crop the strip uses),
            radius 28 outside and 22 inside. cam-window fits the exact ratio
            inside the column in both dimensions (see globals.css). */}
        <div className="cam-stage relative flex min-w-0 flex-1 items-center justify-center">
          <div
            className="cam-window relative rounded-[28px] bg-ink p-2 shadow-paper"
            style={{ aspectRatio: String(shapeRatio), "--cam-ratio": String(shapeRatio) } as CSSProperties}
          >
            {/* The preview shows exactly what the strip keeps: the shape's
                crop of the frame. With phone-like framing on, the video is
                scaled so the 3:4 window fills the bezel box — the same
                pixels encodeShot saves. One <video> element in both modes:
                remounting it would lose the attached stream. */}
            {(() => {
              const phoneCrop = showPhoneFraming && videoSize.w > videoSize.h;
              return (
                <div className={phoneCrop ? "absolute inset-2 overflow-hidden rounded-[22px]" : "contents"}>
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    aria-label="Camera preview"
                    className={phoneCrop ? "rounded-[22px]" : "h-full w-full rounded-[22px] object-cover"}
                    style={
                      phoneCrop
                        ? {
                            position: "absolute",
                            left: "50%",
                            top: "50%",
                            // The 3:4 portrait window's width fills the box,
                            // so the whole frame is this much wider.
                            width: `${(videoSize.w / ((videoSize.h * 3) / 4)) * 100}%`,
                            height: "auto",
                            maxWidth: "none",
                            transform: `translate(-50%, -50%)${showMirror ? " scaleX(-1)" : ""}`,
                            filter: cssFilter(showFilter),
                          }
                        : {
                            transform: showMirror ? "scaleX(-1)" : undefined,
                            filter: cssFilter(showFilter),
                          }
                    }
                  />
                </div>
              );
            })()}
            {/* Viewfinder corners; the face oval is optional. */}
            <div className="pointer-events-none absolute inset-2 rounded-[22px]" aria-hidden>
              <span className="framing-corner left-3 top-3 border-l-2 border-t-2" />
              <span className="framing-corner right-3 top-3 border-r-2 border-t-2" />
              <span className="framing-corner bottom-3 left-3 border-b-2 border-l-2" />
              <span className="framing-corner bottom-3 right-3 border-b-2 border-r-2" />
              {showFraming && <span className="face-oval" />}
            </div>
            {phase === "counting" && countdownSeconds > 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-5">
                <CountdownOrb
                  left={count}
                  total={countdownSeconds}
                  tone="video"
                  cue={count === 1 ? "smile!" : count === 2 ? "pose!" : "get ready"}
                />
                {pose && (
                  <span
                    data-testid="pose-chip"
                    className="anim-rise t-stamp rounded-full bg-ink/85 px-4 py-1.5 text-paper"
                    role="status"
                  >
                    try a {pose}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* The paper strip, filling up as shots drop in — the layout's own
            grid and the shape's cut ratio, exactly like the printed strip.
            booth-strip caps its width by the stage height so a tall strip
            never grows past the controls on a short window. */}
        <SlotStrip
          slots={slots}
          cols={grid.cols}
          aspect={shapeRatio}
          onSlotRetake={beginRetake}
          className={
            (grid.cols > 1
              ? "booth-strip w-[148px] shrink-0 self-center md:w-[176px] xl:w-[192px]"
              : "booth-strip w-[72px] shrink-0 self-center md:w-[88px] xl:w-[96px]")
          }
        />
      </div>

      {/* Bottom controls: hint / coach mark, shot count, the shutter, retake, timer pill. */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        {/* Screen readers hear the countdown; the orb is aria-hidden. */}
        <span className="sr-only" aria-live="assertive">
          {phase === "counting" && countdownSeconds > 0 ? String(count) : ""}
        </span>
        <div className="flex h-6 items-center justify-center gap-2" aria-live="polite">
          {retakeSlot === null && phase === "counting" && countdownSeconds > 0 && !running && (
            <span className="t-stamp opacity-80">tap again to cancel</span>
          )}
          {retakeSlot === null && phase === "idle" && !running && shots.length < shootCount && (
            // While the camera warms up the shutter cannot be tapped, so the
            // warming hint stands in front of the coach mark.
            !warmedUp ? (
              <span className="t-stamp opacity-80" data-testid="warming-hint">
                warming up…
              </span>
            ) : coachOpen ? (
              <span className="coach-mark anim-slap" style={{ "--slap-rotation": "-2deg" } as CSSProperties}>
                tap once · smile once
              </span>
            ) : (
              <span className="t-stamp opacity-80">{shownHint}</span>
            )
          )}
          {retakeSlot !== null && phase === "idle" && !running && (
            <span className="t-stamp opacity-80">{shownHint}</span>
          )}
          {pauseLeft > 0 && (
            <>
              <CountdownOrb left={pauseLeft} tone="surface" size="small" />
              <span className="t-stamp opacity-80">next shot in {pauseLeft}s</span>
            </>
          )}
        </div>

        {/* The shots pills are the REAL layout: one pill = that many cuts in
            the strip, in the default arrangement for the shape. They scroll
            only when a phone cannot hold them, and never show a scrollbar. */}
        <div
          role="group"
          aria-label="Shots to take"
          className="no-scrollbar no-touch-scroll flex max-w-full items-center gap-2 overflow-x-auto px-1 py-1"
        >
          {SHOT_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              className="chip h-11 flex-none"
              disabled={shots.length > 0 || phase !== "idle" || running}
              aria-pressed={shootCount === n}
              onClick={() => setShootPlan(n)}
            >
              {n} {n === 1 ? "shot" : "shots"}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-center gap-6">
          <div className="flex min-w-[104px] justify-center">
            <button
              type="button"
              className="chip h-11"
              disabled={shots.length === 0 || phase !== "idle" || running}
              onClick={() => beginRetake(shots.length - 1)}
            >
              <RotateCcw size={14} aria-hidden /> Retake
            </button>
          </div>

          <ShutterButton
            phase={phase}
            running={running}
            seconds={showCountdown}
            ringKey={ringKey}
            warming={!warmedUp}
            disabled={!running && (phase === "shooting" || cam.status !== "granted")}
            onClick={() => void onShutter()}
          />

          <div className="flex min-w-[104px] justify-center">
            <TimerPill
              seconds={showCountdown}
              disabled={phase !== "idle" || running}
              onChange={(n) => {
                setCount(n);
                setPref("cameraCountdown", n);
              }}
            />
          </div>
        </div>
      </div>

      {/* ?debug=1 (fix plan items 1 and 4): the on-device measurement panel —
          preview brightness, frame size, resizes, the saved shot's
          brightness, the screen orientation. iPad has no console. */}
      {debugOn && (
        <div
          data-testid="debug-panel"
          className="fixed bottom-2 left-2 z-40 max-w-[260px] rounded-xl bg-ink/90 p-2 font-mono text-[10px] leading-4 text-paper"
        >
          <div>preview luma {previewLuma == null ? "?" : previewLuma.toFixed(1)}</div>
          <div>
            video {videoSize.w}x{videoSize.h} · resizes {resizeCount}
          </div>
          <div>shot luma {lastShotLuma == null ? "?" : lastShotLuma.toFixed(1)}</div>
          <div>
            screen {orientation.type || "?"} {orientation.angle}° · warm {warmedUp ? "yes" : "no"} · {showQuality}
          </div>
        </div>
      )}
    </main>
  );
}
