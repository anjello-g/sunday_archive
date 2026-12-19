"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  awaitFonts,
  awaitImage,
  loadAssetImage,
  renderToOffscreen,
  resolveStripElements,
} from "@/lib/rendering/renderer";
import { loadSamplePhotos } from "@/lib/rendering/samplePhotos";
import { getTemplate } from "@/lib/templates";
import { getCanvasForLayout } from "@/lib/layouts";
import { Tape, type TapeColour } from "@/components/ui/Card";

// The Home wall (brief: "6 to 8 rendered strips taped on the wall with slow
// drift"). Every strip is the real renderer's output for a template filled
// with the sample portraits, so the wall shows the styles the booth makes.
// Strips render one per frame so the first paint of Home stays quick.

// A spot on the wall, in percent of the booth window. rot is the tilt in degrees.
interface Spot {
  x: string;
  y: string;
  w: string;
  rot: number;
}

// Sizes a strip hangs at: phone, tablet portrait, iPad landscape.
interface Hang {
  phone?: boolean;
  tablet?: boolean;
  desk?: boolean;
}

interface StripSpec {
  templateId: string;
  tape: TapeColour;
  phone: Spot;
  tablet?: Spot;
  desk?: Spot;
  // A landscape phone window (wide and under 500 px tall).
  short?: Spot;
  hang: Hang;
}

const STRIPS: StripSpec[] = [
  { templateId: "blue-picnic", tape: "sun", phone: { x: "4%", y: "40%", w: "27%", rot: -8 }, tablet: { x: "4%", y: "47%", w: "17%", rot: -9 }, desk: { x: "3%", y: "50%", w: "9.5%", rot: -9 }, hang: { phone: true, tablet: true, desk: true } },
  { templateId: "cherry-blossom", tape: "mist", phone: { x: "37%", y: "46%", w: "27%", rot: 6 }, tablet: { x: "24%", y: "54%", w: "17%", rot: 6 }, desk: { x: "14.5%", y: "48%", w: "9.5%", rot: 6 }, hang: { phone: true, tablet: true, desk: true } },
  { templateId: "film-roll", tape: "blush", phone: { x: "70%", y: "41%", w: "27%", rot: 9 }, tablet: { x: "45%", y: "50%", w: "17%", rot: -5 }, desk: { x: "56%", y: "48%", w: "9.5%", rot: -5 }, short: { x: "76%", y: "26%", w: "12%", rot: -5 }, hang: { phone: true, tablet: true, desk: true } },
  { templateId: "milk-cloud", tape: "sun", phone: { x: "22%", y: "62%", w: "27%", rot: -3 }, tablet: { x: "66%", y: "58%", w: "17%", rot: 7 }, desk: { x: "67%", y: "47%", w: "9.5%", rot: 7 }, hang: { phone: true, tablet: true, desk: true } },
  { templateId: "gallery-frame", tape: "blush", phone: { x: "83%", y: "23%", w: "17%", rot: -7 }, tablet: { x: "83%", y: "23%", w: "17%", rot: -7 }, desk: { x: "78%", y: "26%", w: "9.5%", rot: -7 }, short: { x: "89%", y: "26%", w: "12%", rot: 7 }, hang: { tablet: true, desk: true } },
  { templateId: "mint-dots", tape: "mist", phone: { x: "89%", y: "36%", w: "9.5%", rot: 10 }, desk: { x: "89%", y: "36%", w: "9.5%", rot: 10 }, hang: { desk: true } },
  { templateId: "ribbon-frill", tape: "sun", phone: { x: "83%", y: "52%", w: "17%", rot: -3 }, tablet: { x: "83%", y: "52%", w: "17%", rot: -3 }, desk: { x: "78%", y: "66%", w: "9.5%", rot: -3 }, hang: { tablet: true, desk: true } },
  { templateId: "seoul-mono", tape: "blush", phone: { x: "46%", y: "70%", w: "9.5%", rot: 3 }, desk: { x: "46%", y: "70%", w: "9.5%", rot: 3 }, hang: { desk: true } },
];

const show = (on?: boolean) => (on ? "block" : "none");

function spotVars(spot: Spot, prefix: string): CSSProperties {
  return {
    [`--x${prefix}`]: spot.x,
    [`--y${prefix}`]: spot.y,
    [`--w${prefix}`]: spot.w,
    [`--rot${prefix}`]: `${spot.rot}deg`,
  } as CSSProperties;
}

function stripStyle(spec: StripSpec, index: number): CSSProperties {
  return {
    ...spotVars(spec.phone, ""),
    "--d": show(spec.hang.phone),
    ...(spec.tablet ? spotVars(spec.tablet, "m") : {}),
    "--dm": show(spec.hang.tablet),
    ...(spec.desk ? spotVars(spec.desk, "h") : {}),
    "--dh": show(spec.hang.desk),
    ...(spec.short ? spotVars(spec.short, "s") : {}),
    "--drift-delay": `${(index * -1.7).toFixed(1)}s`,
  } as CSSProperties;
}

// One render at a time, each after a frame, shared by every strip.
let queue: Promise<unknown> = Promise.resolve();
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

function WallStrip({ spec, index }: { spec: StripSpec; index: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [drawn, setDrawn] = useState(false);
  // Bumped by the ResizeObserver when the strip changes size, to re-render sharp.
  const [tick, setTick] = useState(0);
  const template = useMemo(() => getTemplate(spec.templateId), [spec.templateId]);
  const canvasDef = useMemo(() => getCanvasForLayout(template.layout.id), [template]);

  useEffect(() => {
    let alive = true;
    queue = queue
      .then(async () => {
        await nextFrame();
        try {
          const photos = await loadSamplePhotos();
          // The resolved set, so a strip-text caption's own characters load
          // in the face that will draw them (fix plan item 3).
          await awaitFonts(resolveStripElements(template));
          const assets = template.elements.flatMap((el) =>
            el.type === "sticker" || el.type === "frill" ? [el.asset] : []
          );
          await Promise.all(assets.map((p) => awaitImage(loadAssetImage(p))));
          if (!alive) return;
          const canvasEl = canvasRef.current;
          const box = wrapRef.current;
          if (!canvasEl || !box) return;
          const cssWidth = box.clientWidth || 120;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const scale = Math.min(1.4, Math.max(0.18, (cssWidth * dpr * 1.12) / canvasDef.w));
          const off = renderToOffscreen(
            {
              template,
              layoutId: template.layout.id,
              shapeId: template.layout.shape,
              photos,
            },
            scale
          );
          canvasEl.width = off.width;
          canvasEl.height = off.height;
          const ctx = canvasEl.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(off, 0, 0);
          setDrawn(true);
        } catch (err) {
          console.error(`[BoothWall] Could not render ${template.id}:`, err);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [template, canvasDef, tick]);

  // A resize (turning the iPad, a new window size) changes the CSS width of a
  // strip: re-render it at the new scale once the layout has settled.
  useEffect(() => {
    const box = wrapRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    let last = box.clientWidth;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (Math.abs(box.clientWidth - last) > 3) {
          last = box.clientWidth;
          setTick((t) => t + 1);
        }
      });
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="wall-strip" style={stripStyle(spec, index)} data-short={spec.short ? "show" : "hide"}>
      <div
        ref={wrapRef}
        className={`relative bg-paper ${drawn ? "anim-fade-in" : "opacity-0"}`}
        style={{ aspectRatio: `${canvasDef.w} / ${canvasDef.h}` }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden
          className="absolute inset-0 h-full w-full"
          style={{ filter: "drop-shadow(0 12px 12px rgba(27, 26, 23, 0.28))" }}
        />
      </div>
      <Tape colour={spec.tape} className="h-4 w-[3.5rem]" />
    </div>
  );
}

/** The strips hanging on the Home wall. Decorative: hidden from assistive tech.
 *  The wall shifts a few pixels with the pointer (mini-interaction 12). */
export function BoothWall() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    let frame = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Hidden (another app, the lock screen) or reduced motion: the wall
    // stays still. The flag on <html> pauses the strips' drift and the
    // Start pill's breathing in CSS for the same time.
    const onVis = () => document.documentElement.toggleAttribute("data-wall-paused", document.visibilityState === "hidden");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    const onMove = (e: PointerEvent) => {
      if (document.hidden || reduce.matches) return;
      const x = (e.clientX / window.innerWidth - 0.5) * 2;
      const y = (e.clientY / window.innerHeight - 0.5) * 2;
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => setOffset({ x: x * 6, y: y * 4 }));
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("visibilitychange", onVis);
      document.documentElement.removeAttribute("data-wall-paused");
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div
        className="wall-parallax"
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      >
        {STRIPS.map((spec, index) => (
          <WallStrip key={spec.templateId} spec={spec} index={index} />
        ))}
      </div>
    </div>
  );
}
