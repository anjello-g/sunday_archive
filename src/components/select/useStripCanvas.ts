"use client";

// Sunday Archive — a strip preview drawn by the single renderer.
//
// Every preview on Select comes through this hook. The wrapper carries the
// aspect ratio of its own canvas (`aspect` from the layout's canvas width and
// height) and the canvas fills the wrapper, so a preview is never stretched:
// the strip prints out of the renderer at the layout's ratio and the box
// around it has the same one.

import { useEffect, useMemo, useState, type RefObject } from "react";
import {
  awaitFonts,
  awaitImage,
  loadAssetImage,
  renderToOffscreen,
  resolveStripElements,
} from "@/lib/rendering/renderer";
import { usePref } from "@/lib/storage/prefs";
import { loadSamplePhotos } from "@/lib/rendering/samplePhotos";
import { getCanvasForLayout, getSlots } from "@/lib/layouts";
import { enqueueRender } from "@/lib/rendering/renderQueue";
import type { LayoutId, ShapeId, TemplateFile } from "@/types";

// Small renders are kept per template, layout and rounded width: a roll that
// scrolls out and back in does not render again.
const rendered = new Map<string, HTMLCanvasElement>();

const MAX_DPR = 2;

export interface StripCanvas {
  /** "canvas width / canvas height": the aspect ratio of the preview box. */
  aspect: string;
  canvasDef: { w: number; h: number };
  /** True once the strip is drawn for the current template and layout. */
  drawn: boolean;
  /** `template:layout:shape` of the strip on the canvas. */
  drawnKey: string | null;
}

interface Options {
  template: TemplateFile;
  layoutId: LayoutId;
  shapeId: ShapeId;
  // The canvas and the box around it, created by the component (useRef). The
  // box must carry `aspect` as its aspect ratio.
  canvasRef: RefObject<HTMLCanvasElement | null>;
  boxRef: RefObject<HTMLDivElement | null>;
}

export function useStripCanvas({ template, layoutId, shapeId, canvasRef, boxRef }: Options): StripCanvas {
  const [state, setState] = useState<{ drawnKey: string | null }>({ drawnKey: null });
  // Bumped when the box changes size, to render sharp at the new scale.
  const [width, setWidth] = useState(0);
  // The strip-text setting is part of a preview (fix plan item 3), so its
  // value belongs in the render key: a text change re-renders the rolls and
  // never serves a stale cached canvas.
  const footerOn = usePref("footerTextOn", false);
  const footerText = usePref("footerText", "");
  const footerKeepDate = usePref("footerKeepDate", true);
  const footerKey = footerOn ? `f:${footerText}|${footerKeepDate ? 1 : 0}` : "f:off";
  const canvasDef = useMemo(() => getCanvasForLayout(layoutId, shapeId), [layoutId, shapeId]);
  const key = `${template.id}:${layoutId}:${shapeId}:${footerKey}`;

  useEffect(() => {
    let alive = true;
    const run = async () => {
      const canvasEl = canvasRef.current;
      const box = boxRef.current;
      if (!canvasEl || !box) return;
      const cssWidth = box.clientWidth || width || canvasDef.w * 0.15;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const scale = Math.min(
        1.4,
        Math.max(0.08, (cssWidth * dpr * 1.12) / canvasDef.w)
      );
      const bucket = Math.round(cssWidth * dpr);
      const cacheKey = `${key}:${bucket}`;
      let off = rendered.get(cacheKey);
      if (!off) {
        const samples = await loadSamplePhotos();
        // A preview always shows a FULL strip ("always preview with a sample
        // set"): when the layout has more cuts than there are sample photos
        // the set repeats from the top, so no cut stays an empty placeholder.
        const cutCount = getSlots(layoutId, shapeId).length;
        const photos = Array.from(
          { length: cutCount },
          (_, i) => samples[i % Math.max(samples.length, 1)] ?? null
        );
        // The resolved set, so a strip-text caption's own characters load in
        // the face that will draw them (fix plan item 3).
        await awaitFonts(resolveStripElements(template));
        const assets = template.elements.flatMap((el) =>
          el.type === "sticker" || el.type === "frill" ? [el.asset] : []
        );
        await Promise.all(assets.map((p) => awaitImage(loadAssetImage(p))));
        off = renderToOffscreen(
          { template, layoutId, shapeId, photos },
          scale
        );
        rendered.set(cacheKey, off);
      }
      if (!alive) return;
      canvasEl.width = off.width;
      canvasEl.height = off.height;
      const ctx = canvasEl.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(off, 0, 0);
      setState({ drawnKey: key });
    };
    enqueueRender(run).catch((err: unknown) => {
      console.error(`[useStripCanvas] Could not render ${template.id}:`, err);
    });
    return () => {
      alive = false;
    };
  }, [key, template, layoutId, shapeId, canvasDef, width, canvasRef, boxRef]);

  // A resize (turning the iPad, a new breakpoint) changes the box's CSS size:
  // measure it so the render is made at the new scale.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    let last = box.clientWidth;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (Math.abs(box.clientWidth - last) > 3) {
          last = box.clientWidth;
          setWidth(box.clientWidth);
        }
      });
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [boxRef]);

  return {
    aspect: `${canvasDef.w} / ${canvasDef.h}`,
    canvasDef,
    drawn: state.drawnKey === key,
    drawnKey: state.drawnKey,
  };
}
