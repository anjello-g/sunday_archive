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

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/ui/TopBar";
import { PrintMachine, type PrintState } from "@/components/export/PrintMachine";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import {
  renderPrintSheet,
  tryShareFile,
  downloadBlob,
  suggestFilename,
  renderExportFile,
  type ExportFormat,
  type ExportOptions,
} from "@/lib/exporter";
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
import { startPrinterSounds, stopPrinterSounds } from "@/lib/exporter/printSound";
import { getTemplate } from "@/lib/templates";
import { Download, FolderOpen, Images, Printer, RotateCcw, Share2, AlertTriangle } from "lucide-react";

const FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: "png", label: "PNG" },
  { id: "jpeg", label: "JPEG" },
  { id: "pdf", label: "PDF" },
];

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
  const [scale, setScale] = useState<1 | 2>(1);
  const [includeBg, setIncludeBg] = useState(true);
  const [cutLine, setCutLine] = useState(false);
  const [status, setStatus] = useState<"idle" | "preparing" | "ready" | "sharing" | "error">("idle");
  const [statusMsg, setStatusMsg] = useState<string>("");
  // Share support never changes during a visit: read it once, not in an effect.
  // The lazy read runs on the client's FIRST render, though, while the server
  // had no navigator — so anything derived from it must wait for hydration
  // (see dateStamp below) or React reports a hydration mismatch.
  const [canShare] = useState<boolean>(() => {
    if (typeof navigator === "undefined") return false;
    const nav = navigator as any;
    return typeof nav.canShare === "function" && typeof nav.share === "function";
  });
  // The counter number on the ticket, fixed for this visit.
  const [counterNo] = useState(() => counterNumber(photos, templateId, layoutId, shapeId));
  // Once a copy has left the app (shared, saved or printed), offer a restart.
  const [done, setDone] = useState(false);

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
    resetSession();
    void clearDraft();
    router.push("/");
  };

  // GIF of the shots (plan: "GIF from the shots"): one frame per placed photo.
  const onGif = async () => {
    try {
      setStatus("preparing");
      setStatusMsg("Building the GIF…");
      const blob = await renderShotGif(photos, { ratio: getShapeRatio(shapeId) });
      const now = new Date();
      const stamp = `Sunday-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
        now.getDate()
      ).padStart(2, "0")}.gif`;
      downloadBlob(new File([blob], stamp, { type: "image/gif" }), stamp);
      setStatus("ready");
      setStatusMsg("GIF saved.");
      setDone(true);
    } catch (e: any) {
      setStatus("error");
      setStatusMsg(e?.message || "GIF failed.");
    }
  };

  const canvasDef = getCanvasForLayout(layoutId, shapeId);
  const stripVars = { "--r": canvasDef.w / canvasDef.h } as CSSProperties;

  // Pre-rendered File — share on tap, no long await inside the user gesture.
  const preparedFileRef = useRef<File | null>(null);

  const hydrated = useHydrated();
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

  // The share capability note follows the same rule (see canShare above).
  const shareNote = hydrated && !canShare;

  // Render preview.
  useEffect(() => {
    let cancelled = false;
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
      const cv = getCanvasForLayout(layoutId);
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
    render();
    return () => {
      cancelled = true;
    };
  }, [template, layoutId, shapeId, photos, overrides, includeBg]);

  // Detect share capability.

  // Pre-render the export File when format/scale/bg changes.
  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      setStatus("preparing");
      setStatusMsg("Preparing file…");
      try {
        const opts: ExportOptions = { format, scale, background: includeBg };
        const filename = suggestFilename(layoutId, format);
        const file = await renderExportFile(
          {
            template,
            layoutId,
            shapeId,
            photos,
            elementsOverride: overrides,
            drawBackground: includeBg,
          },
          opts,
          filename
        );
        if (cancelled) return;
        preparedFileRef.current = file;
        setStatus("ready");
        setStatusMsg("");
      } catch (e: any) {
        if (cancelled) return;
        setStatus("error");
        setStatusMsg(e?.message || "Export failed.");
      }
    };
    prepare();
    return () => {
      cancelled = true;
    };
  }, [format, scale, includeBg, template, layoutId, shapeId, photos, overrides]);

  const onShare = async () => {
    const file = preparedFileRef.current;
    if (!file) return;
    setStatus("sharing");
    const result = await tryShareFile(file);
    if (result === "shared") {
      setStatus("ready");
      setStatusMsg("Shared.");
      setDone(true);
    } else if (result === "cancelled") {
      setStatus("ready");
      setStatusMsg("");
    } else {
      downloadBlob(file, file.name);
      setStatus("ready");
      setStatusMsg("Saved to downloads.");
      setDone(true);
    }
  };

  const onDownload = () => {
    const file = preparedFileRef.current;
    if (!file) return;
    downloadBlob(file, file.name);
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
            onReplay={() => setPrintState("warming")}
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
                {cuts} cuts · {template.name} · {format.toUpperCase()}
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

        {/* Share / Save / Print / Strip Wall bento. */}
        <section aria-label="Share and save" className="anim-rise col-span-4 min-w-0 md:col-span-6" style={{ "--rise-delay": "120ms" } as CSSProperties}>
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2">
            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "180ms" } as CSSProperties}>
              <h2 className="t-label">Share</h2>
              <p className="t-stamp text-ink-soft">AirDrop, Messages, Save Image</p>
              <Button onClick={onShare} disabled={status !== "ready"} className="w-full justify-center">
                <Share2 size={18} aria-hidden /> Share the strip
              </Button>
              <p className="t-stamp text-ink-soft">On iPhone, Save Image puts the strip in Photos.</p>
              {/* Only the browser knows whether sharing is supported; the note
                  appears after hydration so the server HTML always matches. */}
              {shareNote && <p className="t-stamp text-ink-soft">Sharing is not supported here — use Save.</p>}
            </div>

            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "240ms" } as CSSProperties}>
              <h2 className="t-label">Save</h2>
              {/* 12 px between chip rows: each chip's 6 px hit halo needs 6 px of
                  free space above and below to reach a 48 px tap height. */}
              <div className="flex flex-wrap gap-x-2 gap-y-3">
                {FORMATS.map((f) => (
                  <Chip key={f.id} active={format === f.id} onClick={() => setFormat(f.id)} ariaLabel={`Format ${f.label}`}>
                    {f.label}
                  </Chip>
                ))}
                <Chip active={scale === 1} onClick={() => setScale(1)} ariaLabel="Quality 300 dpi">300 dpi</Chip>
                <Chip active={scale === 2} onClick={() => setScale(2)} ariaLabel="Quality 600 dpi">600 dpi</Chip>
              </div>
              <Button variant="secondary" onClick={onDownload} className="w-full justify-center">
                <Download size={18} aria-hidden /> Save a copy
              </Button>
              <Button variant="secondary" onClick={() => void onGif()} className="w-full justify-center">
                <Images size={18} aria-hidden /> Save the shots as a GIF
              </Button>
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

            <div className="card anim-rise flex flex-col items-start gap-2 p-4" style={{ "--rise-delay": "360ms" } as CSSProperties}>
              <h2 className="t-label">Strip Wall</h2>
              <p className="t-stamp text-ink-soft">
                {saveState === "saved"
                  ? "Saved to your Strip Wall"
                  : saveState === "failed"
                  ? "Could not save to Strip Wall — use Save"
                  : "Saving to your Strip Wall…"}
              </p>
              <Button variant="secondary" onClick={() => router.push("/projects")} className="w-full justify-center">
                <FolderOpen size={18} aria-hidden /> Open your wall
              </Button>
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
    </main>
  );
}
