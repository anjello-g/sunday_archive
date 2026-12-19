"use client";

// Settings: the Strip text card (fix plan item 3) — one line of your own
// words in the footer of every style, whatever the style. The preview is
// drawn by the real renderer, refreshed 250 ms after typing stops. Saved
// strips keep the words they were made with (autosave freezes the caption
// as an ordinary edit).

import { useEffect, useRef, useState } from "react";
import { getTemplate } from "@/lib/templates";
import { getCanvasForLayout, getSlots } from "@/lib/layouts";
import { loadSamplePhotos } from "@/lib/rendering/samplePhotos";
import { awaitFonts, renderToOffscreen, resolveStripElements } from "@/lib/rendering/renderer";
import { enqueueRender } from "@/lib/rendering/renderQueue";
import { setPref, usePref } from "@/lib/storage/prefs";
import { useHydrated } from "@/lib/useHydrated";
import { Button } from "@/components/ui/Button";
import { useSessionStore } from "@/store/session";
import { FOOTER_TEXT_MAX, footerEditsForSave } from "@/lib/templates/footerText";

// The preview canvas' width; its height follows the layout.
const PREVIEW_W = 132;

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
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

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`chip h-9 ${active ? "chip-sun" : ""}`} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

export function StripTextCard() {
  const mounted = useHydrated();
  const on = usePref("footerTextOn", false);
  const keepDate = usePref("footerKeepDate", true);
  const stored = usePref("footerText", "");
  const templateId = useSessionStore((s) => s.templateId);
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const showOn = mounted ? on : false;
  const showKeep = mounted ? keepDate : true;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The field's working copy (null until the first keystroke; the stored pref
  // shows until then), and the value the preview renders: the pref is written
  // and the preview redrawn only after typing has stopped.
  const [draft, setDraft] = useState<string | null>(null);
  const [debounced, setDebounced] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const value = draft ?? (mounted ? stored : "");

  const onType = (next: string) => {
    const clipped = next.slice(0, FOOTER_TEXT_MAX);
    setDraft(clipped);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setDebounced(clipped);
      setPref("footerText", clipped);
    }, 250);
  };
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    []
  );

  useEffect(() => {
    if (!mounted) return;
    let alive = true;
    const job = async () => {
      const template = getTemplate(templateId);
      // The words as they will be saved: an ordinary edit of the caption
      // line, exactly what the renderer will draw.
      const edits = footerEditsForSave(template, [], {
        on: showOn,
        text: debounced ?? stored,
        keepDate: showKeep,
      });
      const samples = await loadSamplePhotos();
      const cutCount = getSlots(layoutId, shapeId).length;
      const photos = Array.from({ length: cutCount }, (_, i) => samples[i % Math.max(samples.length, 1)] ?? null);
      await awaitFonts(resolveStripElements(template, edits));
      const canvasDef = getCanvasForLayout(layoutId, shapeId);
      const off = renderToOffscreen(
        { template, layoutId, shapeId, photos, elementsOverride: edits },
        PREVIEW_W / canvasDef.w
      );
      if (!alive) return;
      const el = canvasRef.current;
      if (!el) return;
      el.width = off.width;
      el.height = off.height;
      el.getContext("2d")?.drawImage(off, 0, 0);
    };
    enqueueRender(job).catch((err: unknown) => console.error("[Settings] Preview failed:", err));
    return () => {
      alive = false;
    };
  }, [mounted, showOn, showKeep, debounced, stored, templateId, layoutId, shapeId]);

  const count = value.length;

  return (
    <section aria-labelledby="strip-text" className="rounded-[24px] border-2 border-ink bg-paper p-5 shadow-paper">
      <h2 id="strip-text" className="t-stamp text-ink-soft">
        Strip text
      </h2>
      <Row title="Use on every style" hint="One line of your words in the footer of every strip, whatever the style. Off: each style keeps its own text.">
        <Chip
          active={showOn}
          onClick={() => {
            setPref("footerTextOn", true);
          }}
        >
          On
        </Chip>
        <Chip
          active={!showOn}
          onClick={() => {
            setPref("footerTextOn", false);
          }}
        >
          Off
        </Chip>
      </Row>
      {showOn && (
        <>
          <div className="mt-3 flex flex-col gap-1 text-sm">
            <label htmlFor="footer-text" className="font-semibold text-ink">
              Your words
            </label>
            <input
              id="footer-text"
              data-testid="footer-text-input"
              className="field"
              maxLength={FOOTER_TEXT_MAX}
              value={value}
              placeholder="e.g. our sunday"
              onChange={(e) => onType(e.target.value)}
            />
            <p className="text-xs text-ink-soft">
              {count}/{FOOTER_TEXT_MAX} · {"{{date}}"} inserts today&apos;s date
            </p>
          </div>
          <Row title="Keep the date" hint="Keep the style's own date line under your words.">
            <Chip
              active={showKeep}
              onClick={() => {
                setPref("footerKeepDate", true);
              }}
            >
              On
            </Chip>
            <Chip
              active={!showKeep}
              onClick={() => {
                setPref("footerKeepDate", false);
              }}
            >
              Off
            </Chip>
          </Row>
          <div className="mt-3 flex items-start gap-3">
            <canvas
              ref={canvasRef}
              data-testid="footer-preview"
              className="w-[132px] flex-none rounded-md border border-ink/20"
              aria-label="Preview of the strip text on the current style"
            />
            <p className="t-stamp text-ink-soft">
              The current style, previewed with your words. Saved strips keep the words they were made with.
            </p>
          </div>
        </>
      )}
      <Button
        variant="ghost"
        className="mt-3 self-start"
        onClick={() => {
          setPref("footerTextOn", false);
        }}
      >
        Use each style&apos;s own text
      </Button>
    </section>
  );
}
