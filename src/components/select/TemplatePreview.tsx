"use client";

// A template in the Studio's style grid: the strip as the renderer draws it
// with the sample portraits, in a box with the canvas's own aspect ratio
// (useStripCanvas), so the preview is never stretched.

import { useRef } from "react";
import type { TemplateFile } from "@/types";
import { useStripCanvas } from "./useStripCanvas";

interface TemplatePreviewProps {
  template: TemplateFile;
  layoutId: TemplateFile["layout"]["id"];
  shapeId: TemplateFile["layout"]["shape"];
  selected: boolean;
  onSelect: () => void;
}

export function TemplatePreview({ template, layoutId, shapeId, selected, onSelect }: TemplatePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const strip = useStripCanvas({ template, layoutId, shapeId, canvasRef, boxRef });
  return (
    <button
      type="button"
      className={`block w-full rounded-[12px] border-2 p-1 transition ${
        selected ? "border-blue bg-mist" : "border-transparent hover:bg-paper-deep"
      }`}
      aria-pressed={selected}
      aria-label={`Use style ${template.name}`}
      onClick={onSelect}
    >
      <div
        ref={boxRef}
        className={`relative w-full bg-paper transition-opacity duration-150 ${
          strip.drawn ? "opacity-100" : "opacity-0"
        }`}
        style={{ aspectRatio: strip.aspect }}
      >
        <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full object-contain" />
      </div>
      <span className="t-label mt-1 block truncate px-1 text-center">{template.name}</span>
    </button>
  );
}
