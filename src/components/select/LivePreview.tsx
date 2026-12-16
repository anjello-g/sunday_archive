"use client";

// The live preview of the selected strip (brief: "Centre: large live preview
// of the selected strip, on a mist well, rotated -2 degrees, with real sample
// photos. Choice changes the preview instantly with a print-out animation.").
//
// The strip is the renderer's output for the current template and layout
// filled with the sample portraits. The stage is a size container, so the
// strip is fitted by its own canvas ratio in CSS (cqw/cqh), never by a fixed
// box. While the next strip renders, the old one is tucked into the slot;
// when the new one is on the canvas it slides out (sa-print-out, 600 ms).

import { useRef } from "react";
import type { CSSProperties } from "react";
import { useStripCanvas } from "./useStripCanvas";
import { BackdropPicker } from "./BackdropPicker";
import { BACKDROP_WELL, useBackdrop } from "@/lib/backdrop";
import type { LayoutId, ShapeId, TemplateFile } from "@/types";

export function LivePreview({
  template,
  layoutId,
  shapeId,
}: {
  template: TemplateFile;
  layoutId: LayoutId;
  shapeId: ShapeId;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const strip = useStripCanvas({ template, layoutId, shapeId, canvasRef, boxRef });
  const backdrop = useBackdrop();
  const stale = !strip.drawn;

  return (
    <div
      className="relative overflow-hidden rounded-[28px] px-5 pt-4 pb-5 transition-colors duration-200"
      style={{ background: BACKDROP_WELL[backdrop] }}
    >
      <div className="print-stage h-[clamp(240px,54dvh,520px)]" style={stripVars(strip)}>
        {/* The slot the strip prints out of. Sits above the stage content. */}
        <div aria-hidden className="print-slot" style={stripVars(strip)} />
        <div className={stale ? "print-stale" : "anim-print-out"}>
          <div
            className="-rotate-2"
            style={{ filter: "drop-shadow(0 12px 12px rgba(27, 26, 23, 0.28))" }}
          >
            <div
              ref={boxRef}
              className={`print-strip relative bg-paper transition-opacity duration-150 ${
                strip.drawn ? "opacity-100" : "opacity-0"
              }`}
              style={stripVars(strip)}
            >
              <canvas
                ref={canvasRef}
                className="absolute inset-0 h-full w-full object-contain"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Chosen style gets a sticker slap (brief, Select): remounted on every
          style change so the slap replays. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={template.id}
        src="/assets/stickers/star.svg"
        alt=""
        aria-hidden
        className="anim-slap pointer-events-none absolute right-3 top-3 h-10 w-10"
        style={{ "--slap-rotation": "10deg", transform: "rotate(10deg)" } as CSSProperties}
      />

      <BackdropPicker className="mx-auto mt-4" />
    </div>
  );
}

/** The canvas ratio of the strip, for the print-stage CSS (--r). */
function stripVars(strip: { canvasDef: { w: number; h: number } }): CSSProperties {
  return {
    "--r": strip.canvasDef.w / strip.canvasDef.h,
  } as CSSProperties;
}
