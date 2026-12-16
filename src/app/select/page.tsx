"use client";

// Select (brief): "Bento. Left rail: three step cards (Layout, Shape, Style)
// that collapse after choice. Centre: large live preview of the selected
// strip, on a mist well, rotated -2 degrees, with real sample photos. Right:
// style rolls grouped by family, horizontal scroll, 'New' badges. Bottom bar
// holds the yellow 'Use this style'."

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Dices } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { TopBar } from "@/components/ui/TopBar";
import { LivePreview } from "@/components/select/LivePreview";
import { StyleRolls } from "@/components/select/StyleRolls";
import { StepCards, type Done, type Step } from "@/components/select/StepCards";
import { getCutsForLayout } from "@/lib/layouts";
import { getTemplate, templatesByFamily, TEMPLATES } from "@/lib/templates";
import { useSessionStore } from "@/store/session";
import type { LayoutId, ShapeId, TemplateFile } from "@/types";

export default function SelectPage() {
  const router = useRouter();
  const templateId = useSessionStore((s) => s.templateId);
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const setTemplate = useSessionStore((s) => s.setTemplate);
  const setLayout = useSessionStore((s) => s.setLayout);
  const setShape = useSessionStore((s) => s.setShape);

  const template = getTemplate(templateId);
  const cuts = getCutsForLayout(layoutId);

  // Step 1 opens first. Each choice collapses its card and opens the next.
  const [open, setOpen] = useState<Step | null>(1);
  const [done, setDone] = useState<Done>([false, false, false]);

  const chooseLayout = (id: LayoutId) => {
    setLayout(id);
    setDone(([_, b, c]) => [true, b, c]);
    setOpen(2);
  };
  const chooseShape = (id: ShapeId) => {
    setShape(id);
    setDone(([a, _, c]) => [a, true, c]);
    setOpen(3);
  };
  const chooseTemplate = (next: TemplateFile) => {
    setTemplate(next.id);
    setDone(([a, b, _]) => [a, b, true]);
    setOpen(null);
  };

  // The style dice (mini-interaction 13): re-print the preview with a random style.
  const shuffleStyle = () => {
    const pool = TEMPLATES.filter((t) => t.id !== templateId);
    if (pool.length === 0) return;
    chooseTemplate(pool[Math.floor(Math.random() * pool.length)]);
  };

  const useStyle = () => router.push("/capture");

  // On the iPad in landscape the rolls panel takes the height between its
  // heading and the bottom bar and scrolls inside. The top bar is as tall as
  // the oversized word, so the room is measured rather than guessed.
  const stylesRef = useRef<HTMLElement | null>(null);
  const rollsHeadRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const section = stylesRef.current;
    const head = rollsHeadRef.current;
    const bar = barRef.current;
    if (!section || !head || !bar || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const room =
        bar.getBoundingClientRect().top - head.getBoundingClientRect().bottom - 24;
      if (room > 0) section.style.setProperty("--panel-h", `${Math.floor(room)}px`);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  return (
    <main className="screen paper-grain pb-32">
      <TopBar title="Select" label="Build your strip" backHref="/" />

      {/* Bento: steps rail left, live preview centre, style wall right. On the
          iPad in landscape the wall gets the wider share — it holds all thirty
          styles and its rolls need room to breathe (4 of 12 was cramped). */}
      <div className="sa-grid items-start gap-y-6">
        <section aria-label="Steps" className="col-span-4 md:col-span-3">
          <StepCards
            open={open}
            done={done}
            layoutId={layoutId}
            shapeId={shapeId}
            template={template}
            onOpen={setOpen}
            onLayout={chooseLayout}
            onShape={chooseShape}
          />
        </section>

        <section aria-label="Preview" className="col-span-4 min-w-0 md:col-span-5 xl:col-span-4">
          <LivePreview template={template} layoutId={layoutId} shapeId={shapeId} />
        </section>

        <section ref={stylesRef} aria-label="Styles" className="col-span-4 min-w-0 md:col-span-8 xl:col-span-5">
          <div ref={rollsHeadRef} className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="t-label">Style rolls</h2>
            <div className="flex items-center gap-2">
              <span className="t-stamp text-ink-soft">{templatesByFamily().length} families</span>
              <IconButton
                icon={Dices}
                label="Shuffle a style"
                size={20}
                onClick={shuffleStyle}
              />
            </div>
          </div>
          <StyleRolls layoutId={layoutId} shapeId={shapeId} selectedId={templateId} onSelect={chooseTemplate} />
        </section>
      </div>

      {/* Bottom bar: what is chosen, and the one yellow action. */}
      <div
        ref={barRef}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/15 bg-paper px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] md:px-9 xl:px-12"
      >
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3">
          <p className="t-label min-w-0 truncate text-ink-soft">
            {cuts} cut{cuts > 1 ? "s" : ""} · {template.name}
          </p>
          <Button onClick={useStyle}>
            Use this style
            <ChevronRight size={18} aria-hidden />
          </Button>
        </div>
      </div>
    </main>
  );
}
