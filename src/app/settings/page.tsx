"use client";

// Settings v2 (mockup 06): the same paper cards, mono stamps and sticker
// shadows as the rest of the app. Left: the camera & booth rows, separated by
// dotted rules, with sun-yellow selected chips. Right: a live preview of the
// timer on the booth blue, and the storage card. No alert(): the persistence
// result is said inline.

import { useEffect, useState, type ReactNode } from "react";
import { useHydrated } from "@/lib/useHydrated";
import { TopBar } from "@/components/ui/TopBar";
import { Button } from "@/components/ui/Button";
import { CountdownOrb } from "@/components/capture/CountdownOrb";
import { usePref, setPref } from "@/lib/storage/prefs";
import { estimateStorage, requestPersistence } from "@/lib/storage/idb";

const COUNTDOWN_OPTIONS = [3, 5, 10, 0];
const PAUSE_OPTIONS = [1, 3, 5];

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
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-dotted border-ink/25 py-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-xs text-ink-soft">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Option({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`chip h-9 ${active ? "chip-sun" : ""}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function SettingsPage() {
  const mirror = usePref("cameraMirrored", true);
  const countdown = usePref("cameraCountdown", 3);
  const autoShoot = usePref("cameraAutoSet", false);
  const pause = usePref("cameraPause", 1);
  const soundOn = usePref("soundOn", false);
  const framingGuide = usePref("framingGuide", true);
  const kiosk = usePref("kioskMode", false);
  const mounted = useHydrated();
  // Render the server's fallbacks until hydrated, so the tree matches.
  const showCountdown = mounted ? countdown : 3;
  const showAuto = mounted ? autoShoot : false;
  const showPause = mounted ? pause : 1;
  const showSound = mounted ? soundOn : false;
  const showFraming = mounted ? framingGuide : true;
  const showMirror = mounted ? mirror : true;
  const showKiosk = mounted ? kiosk : false;
  const [storage, setStorage] = useState<{ quota: number; usage: number; persisted: boolean }>({
    quota: 0,
    usage: 0,
    persisted: false,
  });
  const [persistMessage, setPersistMessage] = useState<string>("");

  useEffect(() => {
    estimateStorage().then(setStorage);
  }, []);

  const onPersist = async () => {
    const ok = await requestPersistence();
    const fresh = await estimateStorage();
    setStorage(fresh);
    setPersistMessage(
      ok
        ? "Storage is persistent — your strips are safe."
        : "This browser did not grant persistent storage. Add the app to your Home Screen for the most reliable storage."
    );
  };

  const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);
  const pct = storage.quota ? Math.min(100, (storage.usage / storage.quota) * 100) : 0;

  return (
    <div className="min-h-screen-d flex flex-col">
      <TopBar title="Settings" backHref="/" />
      <main className="flex-1 overflow-y-auto px-4 pb-12 pt-1 md:px-9 xl:px-12">
        <div className="mx-auto grid max-w-[1280px] gap-5 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          {/* Camera & booth: the rows, on a paper card. */}
          <section
            aria-labelledby="camera-booth"
            className="rounded-[24px] border-2 border-ink bg-paper p-5 shadow-paper md:p-6"
          >
            <h2 id="camera-booth" className="t-stamp mb-3 text-ink-soft">
              Camera &amp; booth
            </h2>
            <SettingRow title="Timer" hint="Seconds between the tap and the photo.">
              {COUNTDOWN_OPTIONS.map((n) => (
                <Option
                  key={n}
                  active={showCountdown === n}
                  onClick={() => {
                    setPref("cameraCountdown", n);
                  }}
                >
                  {n === 0 ? "Off" : `${n}s`}
                </Option>
              ))}
            </SettingRow>
            <SettingRow
              title="Auto set"
              hint="Off: each tap starts the timer for one photo. On: one tap shoots the whole set."
            >
              <Option
                active={showAuto}
                onClick={() => {
                  setPref("cameraAutoSet", true);
                }}
              >
                On
              </Option>
              <Option
                active={!showAuto}
                onClick={() => {
                  setPref("cameraAutoSet", false);
                }}
              >
                Off
              </Option>
            </SettingRow>
            <SettingRow title="Pause between takes" hint="Breathing room after each shot (auto set only).">
              {PAUSE_OPTIONS.map((n) => (
                <Option
                  key={n}
                  active={showPause === n}
                  onClick={() => {
                    setPref("cameraPause", n);
                  }}
                >
                  {n}s
                </Option>
              ))}
            </SettingRow>
            <SettingRow title="Tick sound" hint="A soft tick each second, shutter click on the photo.">
              <Option
                active={showSound}
                onClick={() => {
                  setPref("soundOn", true);
                }}
              >
                On
              </Option>
              <Option
                active={!showSound}
                onClick={() => {
                  setPref("soundOn", false);
                }}
              >
                Off
              </Option>
            </SettingRow>
            <SettingRow title="Framing guide" hint="Faint face oval so everyone fits the crop.">
              <Option
                active={showFraming}
                onClick={() => {
                  setPref("framingGuide", true);
                }}
              >
                On
              </Option>
              <Option
                active={!showFraming}
                onClick={() => {
                  setPref("framingGuide", false);
                }}
              >
                Off
              </Option>
            </SettingRow>
            <SettingRow title="Mirror preview" hint="Show the front camera mirrored.">
              <Option
                active={showMirror}
                onClick={() => {
                  setPref("cameraMirrored", true);
                }}
              >
                On
              </Option>
              <Option
                active={!showMirror}
                onClick={() => {
                  setPref("cameraMirrored", false);
                }}
              >
                Off
              </Option>
            <SettingRow
              title="Event mode"
              hint="Resets after 60 s idle; Projects and Settings hide behind a long-press on the wordmark."
            >
              <Option
                active={showKiosk}
                onClick={() => {
                  setPref("kioskMode", true);
                }}
              >
                On
              </Option>
              <Option
                active={!showKiosk}
                onClick={() => {
                  setPref("kioskMode", false);
                }}
              >
                Off
              </Option>
            </SettingRow>
            </SettingRow>
          </section>

          <div className="flex flex-col gap-5">
            {/* The live timer preview, on the booth blue. */}
            <section
              aria-label="Preview of your timer"
              className="on-blue rounded-[24px] border-2 border-ink bg-blue p-5 text-paper shadow-paper"
            >
              <h2 className="t-stamp">Preview of your timer</h2>
              <div className="mt-4 flex min-h-[210px] flex-col items-center justify-center">
                {showCountdown > 0 ? (
                  <div className="countdown-orb-preview">
                    <CountdownOrb
                      key={showCountdown}
                      left={showCountdown}
                      total={showCountdown}
                      tone="surface"
                      cue="get ready"
                    />
                  </div>
                ) : (
                  <p className="t-h2">Instant photo</p>
                )}
                <p className="t-stamp mt-3 text-center opacity-90">
                  {showCountdown > 0
                    ? `${showCountdown}s between the tap and the photo`
                    : "Timer off · no countdown"}
                </p>
              </div>
            </section>

            {/* Storage: the bar and the persistence button. */}
            <section
              aria-label="Storage"
              className="rounded-[24px] border-2 border-ink bg-paper p-5 shadow-paper"
            >
              <h2 className="t-stamp text-ink-soft">Storage</h2>
              <div
                className="mt-3 h-3 overflow-hidden rounded-full bg-paper-deep"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pct)}
                aria-label="Storage used"
              >
                <div className="h-full rounded-full bg-blue" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                {mb(storage.usage)} MB of {mb(storage.quota)} MB ·{" "}
                {storage.persisted ? "persistent" : "not persistent"}
              </p>
              <Button variant="secondary" className="mt-4 w-full justify-center" onClick={onPersist}>
                Keep my strips safe
              </Button>
              {persistMessage && (
                <p className="mt-2 text-xs text-ink-soft" role="status">
                  {persistMessage}
                </p>
              )}
            </section>
          </div>

          {/* About and the iPad install note, below the two columns. */}
          <section
            aria-label="About"
            className="grid gap-6 rounded-[24px] border-2 border-ink bg-paper p-5 shadow-paper md:col-span-2 md:grid-cols-2 md:p-6"
          >
            <div>
              <h2 className="t-stamp mb-2 text-ink-soft">About</h2>
              <p className="text-sm text-ink-soft">
                <span className="font-semibold text-ink">Sunday Archive</span> — four cuts, one
                little memory.
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                An iPad-first Korean four-cut photobooth studio. Local-first: photos stay on your
                device unless you share them.
              </p>
              <p className="mt-2 text-xs text-ink-soft">
                Built per the asset pack: 6 layouts × 3 shapes, 67 templates in seven families, one
                Canvas 2D renderer for preview and export.
              </p>
            </div>
            <div>
              <h2 className="t-stamp mb-2 text-ink-soft">Install on iPad</h2>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
                <li>Open this page in Safari on your iPad.</li>
                <li>Tap the Share button in the toolbar.</li>
                <li>
                  Tap <span className="text-ink">Add to Home Screen</span>.
                </li>
                <li>Open Sunday Archive from the Home Screen icon. It launches full-screen and works offline.</li>
              </ol>
            </div>
            <div className="md:col-span-2">
              <h2 className="t-stamp mb-2 text-ink-soft">Credits</h2>
              <ul className="space-y-1 text-xs text-ink-soft">
                <li>
                  <span className="font-semibold text-ink">Fonts</span> — Fraunces, Instrument
                  Sans, Gaegu and DM Mono, each under the SIL Open Font License 1.1, self-hosted
                  via Fontsource.
                </li>
                <li>
                  <span className="font-semibold text-ink">GIF encoder</span> — gifenc by Matt
                  DesLauriers, MIT (vendored, unmodified).
                </li>
                <li>
                  <span className="font-semibold text-ink">Stickers, frills and patterns</span> —
                  45 stickers, 6 frills and all pattern tiles are original vector drawings made for
                  Sunday Archive. No third-party artwork is bundled, so nothing here needs an
                  outside credit.
                </li>
                <li>
                  <span className="font-semibold text-ink">Templates</span> — 67 template designs
                  original to this project, in seven families.
                </li>
                <li>
                  Full license texts and sources live in the repo:{" "}
                  <span className="font-mono">docs/LICENSES.md</span>,{" "}
                  <span className="font-mono">docs/ATTRIBUTIONS.md</span> and{" "}
                  <span className="font-mono">docs/STICKER_SOURCES.md</span>.
                </li>
              </ul>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
