"use client";

// v2 (print machine): the ticket is printed by a little machine. It slides out
// of the slot in ten printer-feed steps, settles, is released, and the three
// stickers slap on (≈3.7 s, see print-animation.css). The share / save / print
// cards work from the first second: the file is prepared while it prints.
//
// Export (brief): "Two columns. Left: the finished strip as a 'print counter'
// ticket with a perforated edge. Right: Share, Save, Print, QR cards in a
// 2 x 2 bento. Success moment: strip prints out, three stickers slap on.
// Share is the yellow primary."
//
// The brief allows a QR card only if a QR library is approved, and none was,
// so the fourth card is the Projects wall instead — the strip is already
// saved there when this screen opens.
//
// Saving on a phone (improvement plan, part C): "Save to Photos" opens the
// system share sheet with the image file and nothing else — the one web route
// to Save Image (Photos); the same sheet carries the AirDrop row (Quick Share
// on Android), so one share card covers both. "Save as file" is the plain
// download, which on iPhone and iPad goes to Files. When the sheet is missing
// (an http:// address, a browser without share) or a share fails, the strip is
// shown as a picture to press and hold, with the reason in words. A failed
// share never turns into a silent download.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/ui/TopBar";
import { PrintMachine, type PrintState } from "@/components/export/PrintMachine";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import {
  renderPrintSheet,
  downloadBlob,
  suggestFilename,
  renderExportFile,
  type ExportFormat,
  type ExportOptions,
} from "@/lib/exporter";
import { checkShareSupport, createFileCache, isAndroid, isIOS, shareImageFile } from "@/lib/exporter/share";
import {
  renderStrip,
  awaitFonts,
  awaitImage,
  loadAssetImage,
  type PhotoSource,
} from "@/lib/rendering/renderer";
import { getCanvasForLayout, getShapeRatio } from "@/lib/layouts";
import { useSessionStore, useRequiredCuts } from "@/store/session";
import { renderShotGif } from "@/lib/exporter/gif";
import { useAutosaveOnMount } from "@/lib/session/autosave";
import { clearDraft } from "@/lib/session/draft";
import { useHydrated } from "@/lib/useHydrated";
import { usePref } from "@/lib/storage/prefs";
import { startPrinterSounds, stopPrinterSounds, unlockPrintAudio } from "@/lib/exporter/printSound";
import { getTemplate } from "@/lib/templates";
import { prepareSyncFiles } from "@/lib/localSync/select";
import { useLocalSync } from "@/lib/localSync/useLocalSync";
import type { SyncCandidate } from "@/lib/localSync/types";
import { LocalSyncStatus } from "@/components/export/LocalSyncStatus";
import { Download, FolderOpen, Images, Printer, RotateCcw, AlertTriangle, X } from "lucide-react";

const FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: "png", label: "PNG" },
  { id: "jpeg", label: "JPEG" },
  { id: "pdf", label: "PDF" },
];

// What is kept ready between taps: the file, the settings it was made for,
// and a URL for showing it as a picture.
interface Prepared {
  key: string;
  file: File;
  url: string;
}

// Paper confetti bits for the print-out success moment (mini-interaction 14).
const CONFETTI: Array<{
  x: string;
  y: string;
  dx: string;
  colour: string;
  delay: number;
  spin: number;
}> = [
  { x: "14%", y: "6%", dx: "-22px", colour: "var(--c-sun)", delay: 0, spin: 160 },
  { x: "28%", y: "2%", dx: "18px", colour: "var(--c-blush)", delay: 80, spin: 220 },
  { x: "46%", y: "4%", dx: "-14px", colour: "var(--c-mint)", delay: 160, spin: 140 },
  { x: "62%", y: "1%", dx: "26px", colour: "var(--c-mist)", delay: 240, spin: 200 },
  { x: "78%", y: "7%", dx: "-18px", colour: "var(--c-sun)", delay: 320, spin: 180 },
  { x: "88%", y: "3%", dx: "12px", colour: "var(--c-blush)", delay: 400, spin: 240 },
  { x: "20%", y: "18%", dx: "16px", colour: "var(--c-mint)", delay: 120, spin: 200 },
  { x: "70%", y: "16%", dx: "-20px", colour: "var(--c-sun)", delay: 280, spin: 170 },
];

// The 4-digit number on the print ticket, fixed for this visit. It is derived
// from the strip itself (photo file sizes, dimensions, settings) and never
// drawn at random or read from the clock: on a direct load the server renders
// first and the browser has to repeat the same number, or React reports a
// hydration mismatch. Same strip, same number.
function counterNumber(photos: PhotoSource[], templateId: string, layoutId: string, shapeId: string): string {
  let h = 2166136261;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    // Keeps neighbouring fields apart, empty ones too.
    h ^= 0x7c;
    h = Math.imul(h, 16777619);
  };
  for (const p of photos) mix(p.blob ? `b${p.blob.size}` : `${p.width}x${p.height}`);
  mix(templateId);
  mix(layoutId);
  mix(shapeId);
  return String((h >>> 0) % 10000).padStart(4, "0");
}

export default function ExportPage() {
  const router = useRouter();
  const templateId = useSessionStore((s) => s.templateId);
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const photos = useSessionStore((s) => s.photos);
  const overrides = useSessionStore((s) => s.elementOverrides);
  const resetSession = useSessionStore((s) => s.resetSession);
  const cuts = useRequiredCuts();

  const template = getTemplate(templateId);
  // Reaching this screen keeps the strip: it lands on the Projects wall.
  const saveState = useAutosaveOnMount();
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<ExportFormat>("png");
  // 2x by default (1200 x 3600 for a 2x6): sharp on a phone screen, and far
  // under the 16 megapixel limit iOS puts on a canvas.
  const [scale, setScale] = useState<1 | 2>(2);
  const [includeBg, setIncludeBg] = useState(true);
  const [cutLine, setCutLine] = useState(false);
  const [status, setStatus] = useState<"idle" | "preparing" | "ready" | "sharing" | "error">("idle");
  const [statusMsg, setStatusMsg] = useState<string>("");
  // The counter number on the ticket, fixed for this visit.
  const [counterNo] = useState(() => counterNumber(photos, templateId, layoutId, shapeId));
  // Once a copy has left the app (shared, saved or printed), offer a restart.
  const [done, setDone] = useState(false);
  // The press-and-hold picture, opened full-screen after a share failed.
  const [holdOpen, setHoldOpen] = useState(false);

  const hydrated = useHydrated();
  // Read after hydration only: the server has no navigator, so a value read
  // on the first client render would not match the HTML.
  const ios = hydrated && isIOS();
  const android = hydrated && isAndroid();

  // The printing animation: warming → printing → done. It waits for the strip
  // to be drawn (so the paper never prints blank), and never blocks a button.
  const [printState, setPrintState] = useState<PrintState>("warming");
  const [previewReady, setPreviewReady] = useState(false);
  useEffect(() => {
    // If the preview is slow, print anyway after 2.5 s.
    const t = setTimeout(() => setPreviewReady(true), 2500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!previewReady || printState !== "warming") return;
    // Reduced motion: no animation, the ticket is simply there.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- jump to done per the plan's behaviour rules
      setPrintState("done");
      return;
    }
    // Paint the warming frame first, then start the timeline (print plan §04).
    const id = requestAnimationFrame(() => setPrintState("printing"));
    return () => cancelAnimationFrame(id);
  }, [previewReady, printState]);

  // Print sounds (Settings → "Tick sound") and a short vibration on each feed
  // step (Android only; iOS Safari has no vibrate). Sounds stay silent unless
  // audio was unlocked on the earlier "Looks good" / "Done" tap.
  const soundOn = usePref("soundOn", false);
  useEffect(() => {
    if (printState !== "printing") return;
    const timers: Array<number> = [];
    if (soundOn) startPrinterSounds();
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      for (let step = 0; step < 10; step += 1) {
        timers.push(window.setTimeout(() => navigator.vibrate(8), 400 + step * 220));
      }
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      stopPrinterSounds();
    };
  }, [printState, soundOn]);

  const startOver = () => {
    // Like Projects' "start new": a fresh run begins at template choice, not
    // straight back into the booth.
    resetSession();
    void clearDraft();
    router.push("/select");
  };

  // GIF of the shots: one frame per placed photo. It is built in the
  // background as soon as the shots are in, so the Share tap can open the
  // system share sheet (AirDrop, Messages, Save Image) at once. iOS only opens
  // the sheet within a short moment of the tap, so a GIF built inside the tap
  // would fail.
  const [gifFile, setGifFile] = useState<File | null>(null);
  const [gifState, setGifState] = useState<"idle" | "making" | "ready" | "error">("idle");
  // Style-plan follow-ups: frame speed and a boomerang loop. Changing either
  // rebuilds the GIF.
  const [gifSpeed, setGifSpeed] = useState(600);
  const [gifBoomerang, setGifBoomerang] = useState(false);
  useEffect(() => {
    let cancelled = false;
    // The state moves inside the async body: setState synchronously in the
    // effect's own body would trigger cascading renders.
    (async () => {
      if (photos.length === 0) {
        setGifFile(null);
        setGifState("idle");
        return;
      }
      setGifFile(null);
      setGifState("making");
      try {
        const blob = await renderShotGif(photos, {
          ratio: getShapeRatio(shapeId),
          template,
          delayMs: gifSpeed,
          boomerang: gifBoomerang,
        });
        if (cancelled) return;
        const now = new Date();
        const stamp = `Sunday-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
          now.getDate()
        ).padStart(2, "0")}.gif`;
        setGifFile(new File([blob], stamp, { type: "image/gif" }));
        setGifState("ready");
      } catch {
        if (!cancelled) setGifState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [photos, shapeId, template, gifSpeed, gifBoomerang]);

  // Laptop sync: once the strip is saved and the GIF has settled, render the
  // best PNG and hand it, with the GIF, to the sync queue. Off unless Settings
  // turned it on; never blocks Share, Save or Print. With the Strip Wall off
  // there is no project id — the ticket number is the one-visit export id, so
  // sync keeps working for strips that are kept nowhere.
  const projectId = useSessionStore((s) => s.projectId);
  const wallOn = usePref("stripWallEnabled", true);
  const syncOn = usePref("localSyncEnabled", false);
  const syncId = projectId ?? (wallOn ? null : `export-${counterNo}`);
  const saveReady = wallOn
    ? saveState === "saved"
    : saveState === "skipped" || saveState === "saved";
  const [syncFiles, setSyncFiles] = useState<SyncCandidate[] | null>(null);
  useEffect(() => {
    if (!syncOn || !saveReady || !syncId || photos.length === 0) return;
    if (gifState !== "ready" && gifState !== "error") return;
    let cancelled = false;
    (async () => {
      const s = useSessionStore.getState();
      const out = await prepareSyncFiles({
        exportId: syncId,
        stem: `Sunday-${counterNo}`,
        options: {
          template: getTemplate(s.templateId),
          layoutId: s.layoutId,
          shapeId: s.shapeId,
          photos: s.photos,
          elementsOverride: s.elementOverrides,
          drawBackground: true,
        },
        gif: gifFile,
      });
      if (!cancelled) setSyncFiles(out.candidates);
    })().catch((err) => console.error("[local-sync] Could not prepare the files:", err));
    return () => {
      cancelled = true;
    };
  }, [syncOn, saveReady, syncId, photos, gifState, gifFile, counterNo]);
  const sync = useLocalSync(syncId, syncFiles);

  // Share the GIF: the share call is the first thing after the tap, with the
  // file already made and nothing but { files } (see lib/exporter/share.ts).
  const onShareGif = async () => {
    if (!gifFile) return;
    const outcome = await shareImageFile(gifFile);
    if (outcome === "shared") {
      setStatusMsg("GIF shared.");
      setDone(true);
    } else if (outcome === "cancelled") {
      setStatusMsg("Share cancelled.");
    } else {
      // No share sheet here (http://, an old browser): keep it as a file.
      downloadBlob(gifFile, gifFile.name);
      setStatusMsg("GIF saved as a file.");
      setDone(true);
    }
  };

  const onGif = () => {
    if (!gifFile) return;
    downloadBlob(gifFile, gifFile.name);
    setStatusMsg("GIF saved.");
    setDone(true);
  };

  const canvasDef = getCanvasForLayout(layoutId, shapeId);
  const stripVars = { "--r": canvasDef.w / canvasDef.h } as CSSProperties;

  // The file is made before any tap: iOS only opens the share sheet within a
  // short moment of the tap, so the render can't happen inside it. The cache
  // keeps one file for the current settings and drops a run that a newer
  // settings change has made stale.
  const [cache] = useState(() =>
    createFileCache<ExportOptions>(async (stale, opts) => {
      const s = useSessionStore.getState();
      return renderExportFile(
        {
          template: getTemplate(s.templateId),
          layoutId: s.layoutId,
          shapeId: s.shapeId,
          photos: s.photos,
          elementsOverride: s.elementOverrides,
          drawBackground: opts.background ?? true,
        },
        opts,
        suggestFilename(s.layoutId, opts.format),
        stale
      );
    })
  );
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const preparedRef = useRef<Prepared | null>(null);
  // The settings the file must match: a toggle makes the old file unusable
  // at once, before the new one has been made.
  const fileKey = `${format}|${scale}|${includeBg ? 1 : 0}`;
  const fileReady = status === "ready" && prepared !== null && prepared.key === fileKey;
  const releasePrepared = useCallback(() => {
    const p = preparedRef.current;
    if (p) URL.revokeObjectURL(p.url);
    preparedRef.current = null;
  }, []);
  useEffect(() => releasePrepared, [releasePrepared]);

  // The ticket's date. This page is prerendered at build time, so the date is
  // read in the browser once it has hydrated: in the HTML it would be the
  // build day, and every day after it React would flag the mismatch.
  const dateStamp = hydrated
    ? new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  // Whether the share sheet can be offered here (https://, a browser with a
  // share sheet, a file type it takes). Read on each render: it is a plain
  // lookup, and after hydration only (see the date above).
  const support = hydrated ? checkShareSupport(prepared?.file) : null;
  const shareOff = support !== null && !support.canShareFile;
  const shareReason = support?.reason ?? null;

  // Render preview. The first picture comes at once; a later change (the
  // background switch) waits 300 ms so quick toggles make one render, and a
  // run that was replaced stops before it draws.
  const firstPreviewRef = useRef(true);
  useEffect(() => {
    let cancelled = false;
    const delay = firstPreviewRef.current ? 0 : 300;
    firstPreviewRef.current = false;
    const render = async () => {
      await awaitFonts();
      const assets = Array.from(
        new Set(
          [...template.elements, ...overrides]
            .filter((el) => el.type === "sticker" || el.type === "frill")
            .map((el) => (el as any).asset as string)
        )
      );
      await Promise.all(assets.map((p) => awaitImage(loadAssetImage(p))));
      if (cancelled) return;
      const canvas = previewRef.current;
      if (!canvas) return;
      // The shape decides the cut: without it a portrait or square strip
      // would be previewed at the landscape ratio.
      const cv = getCanvasForLayout(layoutId, shapeId);
      canvas.width = Math.max(1, Math.round(cv.w * 0.22));
      canvas.height = Math.max(1, Math.round(cv.h * 0.22));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      renderStrip(ctx, {
        template,
        layoutId,
        shapeId,
        photos,
        elementsOverride: overrides,
        drawBackground: includeBg,
      });
      setPreviewReady(true);
    };
    const t = window.setTimeout(() => {
      void render();
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [template, layoutId, shapeId, photos, overrides, includeBg]);

  // Make the file for the selected format, size and background. A change
  // waits 300 ms (so a run of taps makes one file, not one each), and the
  // run that was replaced is cancelled: its timer is cleared, the cache is
  // invalidated, and a render already waiting stops at its next step.
  useEffect(() => {
    let stale = true;
    const t = window.setTimeout(() => {
      stale = false;
      setStatus("preparing");
      setStatusMsg("Preparing file…");
      cache
        .warm({ format, scale, background: includeBg })
        .then((file) => {
          if (stale) return;
          releasePrepared();
          const next = { key: fileKey, file, url: URL.createObjectURL(file) };
          preparedRef.current = next;
          setPrepared(next);
          setStatus("ready");
          setStatusMsg("");
        })
        .catch((e: unknown) => {
          if (stale) return;
          setStatus("error");
          setStatusMsg((e as Error)?.message || "Export failed.");
        });
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(t);
      cache.invalidate();
    };
  }, [cache, format, scale, includeBg, fileKey, releasePrepared]);

  // Save to Photos: the share call is the first thing after the tap, with the
  // file that was made beforehand. The same sheet also carries the AirDrop
  // row, so it covers both destinations.
  const onShare = async () => {
    const current = preparedRef.current;
    if (!current || current.key !== fileKey) return;
    setStatus("sharing");
    const outcome = await shareImageFile(current.file);
    if (outcome === "shared") {
      setStatus("ready");
      setStatusMsg("Done.");
      setDone(true);
    } else if (outcome === "cancelled") {
      setStatus("ready");
      setStatusMsg("");
    } else if (outcome === "unsupported") {
      // The reason and the press-and-hold picture are already on the card.
      setStatus("ready");
      setStatusMsg(shareReason ?? "Sharing is off here. Press and hold the picture to save it.");
    } else {
      // Never a silent download: say what happened and show the picture.
      setStatus("ready");
      setStatusMsg("The share sheet did not open. Press and hold the picture to save it.");
      setHoldOpen(true);
    }
  };

  const onDownload = () => {
    const current = preparedRef.current;
    if (!current || current.key !== fileKey) return;
    downloadBlob(current.file, current.file.name);
    setStatusMsg(ios ? "Saved to Files." : "Saved to downloads.");
    setDone(true);
  };

  const onPrintSheet = async () => {
    try {
      setStatus("preparing");
      const blob = await renderPrintSheet(
        {
          template,
          layoutId,
          shapeId,
          photos,
          elementsOverride: overrides,
          drawBackground: includeBg,
        },
        { cutLine, scale: 1 }
      );
      const url = URL.createObjectURL(blob);
      const w = window.open(url, "_blank");
      if (!w) {
        downloadBlob(blob, "sunday-print-sheet.png");
      } else {
        w.focus();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      setStatus("ready");
      setDone(true);
    } catch (e: any) {
      setStatus("error");
      setStatusMsg(e?.message || "Print sheet failed.");
    }
  };

  const onPrint = async () => {
    try {
      setStatus("preparing");
      setStatusMsg("Preparing print…");
      const file = await renderExportFile(
        {
          template,
          layoutId,
          shapeId,
          photos,
          elementsOverride: overrides,
          drawBackground: includeBg,
        },
        { format: "pdf", scale, background: includeBg },
        suggestFilename(layoutId, "pdf")
      );
      const url = URL.createObjectURL(file);
      const w = window.open(url, "_blank");
      if (!w) {
        downloadBlob(file, file.name);
        setStatus("ready");
        setStatusMsg("Print dialog blocked. PDF downloaded instead.");
      } else {
        w.focus();
        setStatus("ready");
        setStatusMsg("Print dialog opened in new tab.");
        setDone(true);
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      }
    } catch (e: any) {
      setStatus("error");
      setStatusMsg(e?.message || "Print failed.");
    }
  };

  return (
    <main className="screen paper-grain pb-24 overflow-x-clip">
      {/* overflow-x-clip: the ticket stickers hang a few px past their wrapper
          (heart at -right-6 + its drop-shadow), which registers as phantom
          sideways scroll on a 360 px phone. Nothing visible sits outside the
          viewport, so clipping there is free — and the print plan's narrow-phone
          check demands no sideways scroll. */}
      <TopBar title="Export" label="Your finished strip" backHref="/studio" />

      <div className="sa-grid items-start gap-y-6">
        {/* The print counter ticket. */}
        <section aria-label="Print counter ticket" className="col-span-4 min-w-0 md:col-span-6">
          <PrintMachine
            state={printState}
            counterNo={counterNo}
            onReplay={() => {
              // Safari may have suspended the audio context since the first
              // print (share sheet, screen lock, background tab). Resume it
              // inside this tap, or the replay runs silent.
              unlockPrintAudio();
              setPrintState("warming");
            }}
            onSkip={() => setPrintState("done")}
            onFinished={() => setPrintState((s) => (s === "printing" ? "done" : s))}
          >
          <div className="relative mx-auto w-fit max-w-full">
            <div className="ticket w-fit max-w-full py-5 pl-9 pr-6">
              <div aria-hidden className="ticket-tear" />
              <div className="flex items-baseline justify-between gap-4">
                <span className="t-stamp text-ink-soft">Sunday Archive</span>
                {/* The date box (.t-stamp-date) is as wide as the longest stamp, so the
                    ticket does not change width when the date lands. */}
                <span className="t-stamp t-stamp-date text-ink-soft">
                  {dateStamp}
                </span>
              </div>
              <p className="mt-1 leading-none" style={{ fontFamily: "var(--font-mono)", fontSize: 40, fontWeight: 500 }}>
                No. {counterNo}
              </p>
              <div className="print-stage mt-3 h-[min(42dvh,400px)] min-[420px]:w-[min(100%,300px)]" style={stripVars}>
                <div>
                  <div className="print-strip relative bg-paper" style={stripVars}>
                    <canvas
                      ref={previewRef}
                      className="print-canvas absolute inset-0 h-full w-full object-contain"
                      aria-label="Strip preview"
                    />
                  </div>
                </div>
              </div>
              <p className="t-stamp mt-3 text-center text-ink-soft">
                {cuts} cuts · {template.name} · {format.toUpperCase()} · {scale * 300} dpi
              </p>
            </div>
            {/* Three stickers slap on after the release. Each hangs off an edge of
                the ticket and keeps clear of its text: the heart down the right
                edge (the machine owns the top edge now), the star outside the
                number, the sparkle past the caption. */}
            {/* eslint-disable @next/next/no-img-element */}
            <img
              src="/assets/stickers/heart.svg"
              alt=""
              aria-hidden
              className="ticket-sticker printer-sticker -right-6 top-6 h-14 w-14"
              style={{ "--slap-rotation": "10deg", "--slap-delay": "2950ms", transform: "rotate(10deg)" } as CSSProperties}
            />
            <img
              src="/assets/stickers/sparkle.svg"
              alt=""
              aria-hidden
              className="ticket-sticker printer-sticker -bottom-4 -left-6 h-12 w-12"
              style={{ "--slap-rotation": "-8deg", "--slap-delay": "3190ms", transform: "rotate(-8deg)" } as CSSProperties}
            />
            <img
              src="/assets/stickers/star.svg"
              alt=""
              aria-hidden
              className="ticket-sticker printer-sticker -left-5 top-16 h-11 w-11"
              style={{ "--slap-rotation": "14deg", "--slap-delay": "3430ms", transform: "rotate(14deg)" } as CSSProperties}
            />
            {/* eslint-enable @next/next/no-img-element */}
            {done && (
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
                {CONFETTI.map((bit, i) => (
                  <span
                    key={i}
                    className="confetti-bit"
                    style={
                      {
                        left: bit.x,
                        top: bit.y,
                        background: bit.colour,
                        "--confetti-delay": `${bit.delay}ms`,
                        "--confetti-x": bit.dx,
                        "--confetti-r": `${bit.spin}deg`,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            )}
          </div>
          </PrintMachine>

          {status === "error" && (
            <p className="t-label mt-3 flex items-center justify-center gap-2 text-tomato" role="alert">
              <AlertTriangle size={16} aria-hidden /> {statusMsg}
            </p>
          )}
          {statusMsg && status !== "error" && (
            <p className="t-stamp mt-3 text-center text-ink-soft" aria-live="polite">
              {statusMsg}
            </p>
          )}
        </section>

        {/* Save to Photos / Save as file / Print / Strip Wall bento. */}
        <section aria-label="Share and save" className="anim-rise col-span-4 min-w-0 md:col-span-6" style={{ "--rise-delay": "120ms" } as CSSProperties}>
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2">
            {/* Save to Photos: the share sheet with the image file and nothing
                else, which offers Save Image. With PDF chosen the sheet can
                only offer Save to Files, so the card says so. */}
            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "180ms" } as CSSProperties}>
              <h2 className="t-label">{format === "pdf" ? "Save to Files" : "Save to Photos"}</h2>
              <div className="flex flex-wrap gap-x-2 gap-y-3">
                {FORMATS.map((f) => (
                  <Chip key={f.id} active={format === f.id} onClick={() => setFormat(f.id)} ariaLabel={`Format ${f.label}`}>
                    {f.label}
                  </Chip>
                ))}
                <Chip active={scale === 1} onClick={() => setScale(1)} ariaLabel="Quality 300 dpi">300 dpi</Chip>
                <Chip active={scale === 2} onClick={() => setScale(2)} ariaLabel="Quality 600 dpi">600 dpi</Chip>
              </div>
              <Button onClick={() => void onShare()} disabled={!fileReady || shareOff} className="w-full justify-center">
                <Images size={18} aria-hidden /> {format === "pdf" ? "Save to Files" : "Save to Photos"}
              </Button>
              <p className="t-stamp text-ink-soft">
                {format === "pdf"
                  ? "In the sheet, tap Save to Files. Photos keeps PNG or JPEG only."
                  : "In the sheet, tap Save Image — the strip lands in Photos. AirDrop is in the same sheet."}
              </p>
              {shareOff && shareReason !== null && (
                <div className="flex w-full flex-col gap-2" data-testid="share-fallback">
                  <p className="t-stamp text-tomato" role="status">
                    {shareReason}
                  </p>
                  <HoldPicture url={prepared?.url ?? null} ios={ios} android={android} compact />
                </div>
              )}
            </div>

            {/* Save as file: the plain download. On iPhone and iPad a download
                goes to the Files app, never to Photos. */}
            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "300ms" } as CSSProperties}>
              <h2 className="t-label">Save as file</h2>
              <p className="t-stamp text-ink-soft">
                {ios ? "Downloads a copy to the Files app, not to Photos." : "Downloads a copy to this device."}
              </p>
              <Button variant="secondary" onClick={onDownload} disabled={!fileReady} className="w-full justify-center">
                <Download size={18} aria-hidden /> Save as file
              </Button>
              {/* GIF playback: frame speed and a boomerang loop (style-plan
                  follow-ups). Each change rebuilds the GIF in the background. */}
              <div className="flex w-full flex-wrap items-center gap-1.5" data-testid="gif-controls" role="group" aria-label="GIF playback">
                <span className="t-stamp text-ink-soft">Speed</span>
                {([["Snap", 400], ["Classic", 600], ["Chill", 900]] as const).map(([label, ms]) => (
                  <button
                    key={ms}
                    type="button"
                    className={`chip h-9 ${gifSpeed === ms ? "chip-sun" : ""}`}
                    aria-pressed={gifSpeed === ms}
                    onClick={() => setGifSpeed(ms)}
                  >
                    {label}
                  </button>
                ))}
                <span className="t-stamp ml-2 text-ink-soft">Boomerang</span>
                <button
                  type="button"
                  className={`chip h-9 ${gifBoomerang ? "chip-sun" : ""}`}
                  aria-label="Boomerang"
                  aria-pressed={gifBoomerang}
                  onClick={() => setGifBoomerang((b) => !b)}
                >
                  {gifBoomerang ? "On" : "Off"}
                </button>
              </div>
              <Button
                variant="secondary"
                onClick={() => void onShareGif()}
                disabled={gifState !== "ready"}
                className="w-full justify-center"
              >
                <Images size={18} aria-hidden />{" "}
                {gifState === "making" ? "Making the GIF…" : gifState === "error" ? "GIF failed" : "Share the GIF (AirDrop, Photos)"}
              </Button>
              <button type="button" className="btn-ghost" onClick={onGif} disabled={gifState !== "ready"}>
                Save the GIF as a file
              </button>
            </div>

            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "300ms" } as CSSProperties}>
              <h2 className="t-label">Print</h2>
              <p className="t-stamp text-ink-soft">Opens the print dialog with a PDF</p>
              <Button variant="secondary" onClick={onPrint} disabled={status === "preparing"} className="w-full justify-center">
                <Printer size={18} aria-hidden /> Print
              </Button>
              <div className="flex items-center gap-2">
                <Chip active={cutLine} onClick={() => setCutLine(!cutLine)} ariaLabel="Cut line on the sheet">Cut line</Chip>
                <button type="button" className="btn-ghost" onClick={onPrintSheet}>
                  4×6 sheet
                </button>
              </div>
            </div>

            <LocalSyncStatus sync={sync} />

            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "360ms" } as CSSProperties} data-testid="wall-card">
              <h2 className="t-label">Strip Wall</h2>
              <p className="t-stamp text-ink-soft" data-testid="wall-card-text">
                {saveState === "skipped"
                  ? "Not kept — the Strip Wall was off at export."
                  : !wallOn
                    ? "Not kept — the Strip Wall is off in Settings."
                    : saveState === "saved"
                      ? "Saved to your Strip Wall"
                      : saveState === "failed"
                        ? "Could not save to Strip Wall — use Save"
                        : "Saving to your Strip Wall…"}
              </p>
              {wallOn ? (
                <Button variant="secondary" onClick={() => router.push("/projects")} className="w-full justify-center">
                  <FolderOpen size={18} aria-hidden /> Open your wall
                </Button>
              ) : (
                <button type="button" className="btn-ghost" onClick={() => router.push("/settings")}>
                  Turn on in Settings
                </button>
              )}
            </div>
          </div>
        </section>

        {done && (
          <div className="col-span-4 flex justify-center md:col-span-12">
            <Button variant="secondary" onClick={startOver} className="justify-center">
              <RotateCcw size={18} aria-hidden /> Start over
            </Button>
          </div>
        )}
      </div>

      {/* The press-and-hold fallback, full-screen: opened when a share failed
          (the sheet did not open), so the strip can still be saved. */}
      {holdOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-paper p-4" role="dialog" aria-modal="true" aria-label="Press and hold to save">
          <div className="flex items-center justify-between gap-3">
            <p className="t-label">Press and hold the picture</p>
            <Button variant="ghost" onClick={() => setHoldOpen(false)} aria-label="Close the picture">
              <X size={20} aria-hidden />
            </Button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden py-3">
            <HoldPicture url={prepared?.url ?? null} ios={ios} android={android} />
          </div>
        </div>
      )}
    </main>
  );
}

// The press-and-hold fallback: the strip as a plain picture, so the system's
// own callout (Add to Photos on iPhone and iPad, Download image on Android)
// appears when a finger holds it. It is shown on the Save to Photos card as
// soon as sharing turns out to be off, and full-screen after a share failed.
function HoldPicture({ url, ios, android, compact }: { url: string | null; ios: boolean; android: boolean; compact?: boolean }) {
  const hint = ios
    ? "Press and hold the picture, then tap Add to Photos."
    : android
      ? "Press and hold the picture, then tap Download image."
      : "Press and hold the picture, then choose Save image as.";
  return (
    <div className="flex w-full flex-col items-center gap-2">
      {url ? (
        // A blob URL of the finished file. It has to be a real <img>: the
        // callout that saves it does not appear over a canvas.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt="Your strip, ready to press and hold"
          className={`press-hold-picture ${compact ? "max-h-[46dvh]" : "max-h-[70dvh]"}`}
        />
      ) : (
        <p className="t-stamp text-ink-soft">Preparing the picture…</p>
      )}
      <p className="t-stamp text-center text-ink-soft">{hint}</p>
    </div>
  );
}
