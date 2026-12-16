"use client";

import { newElementId } from "@/lib/editor/document";
import type { StickerElement, FrillElement } from "@/types";

interface ElementsPanelProps {
  /** Show only stickers, only frills, or both (default). */
  kind?: "stickers" | "frills" | "both";
  onAddSticker: (el: StickerElement) => void;
  onAddFrill: (el: FrillElement) => void;
}

const STICKERS = [
  "stickers/heart.svg",
  "stickers/star.svg",
  "stickers/sparkle.svg",
  "stickers/bow.svg",
  "stickers/blossom.svg",
  "stickers/cloud.svg",
  "stickers/cherry.svg",
  "stickers/daisy.svg",
  "stickers/washi-tape.svg",
  "stickers/film-tab.svg",
  "stickers/ticket-stub.svg",
  "stickers/text-badge.svg",
];

const FRILLS: Array<{ id: string; label: string; edge: "sides" | "top" | "bottom" | "frame" }> = [
  { id: "frills/scallop-edge.svg", label: "Scallop", edge: "bottom" },
  { id: "frills/pearl-dots.svg", label: "Pearl dots", edge: "bottom" },
  { id: "frills/lace-lines.svg", label: "Lace", edge: "sides" },
  { id: "frills/stitched-border.svg", label: "Stitched", edge: "frame" },
  { id: "frills/film-bars.svg", label: "Film bars", edge: "frame" },
  { id: "frills/sprockets.svg", label: "Sprockets", edge: "sides" },
];

export function ElementsPanel({ kind = "both", onAddSticker, onAddFrill }: ElementsPanelProps) {
  const addSticker = (asset: string) => {
    onAddSticker({
      id: newElementId("sticker"),
      type: "sticker",
      asset,
      x: 200,
      y: 200,
      width: 120,
      height: 120,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  const addFrill = (asset: string, edge: "sides" | "top" | "bottom" | "frame") => {
    onAddFrill({
      id: newElementId("frill"),
      type: "frill",
      asset,
      edge,
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  return (
    <div>
      {kind !== "frills" && (
        <>
          <p className="text-xs text-ink-soft mb-2">Stickers</p>
          <div className="grid grid-cols-4 gap-2 mb-4">
            {STICKERS.map((s) => {
              const name = s.replace("stickers/", "").replace(".svg", "");
              return (
                <button
                  key={s}
                  type="button"
                  aria-label={`Add ${name} sticker`}
                  onClick={() => addSticker(s)}
                  className="aspect-square rounded-md border-2 border-black/5 bg-cream flex items-center justify-center hover:border-rose-deep transition"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/assets/${s}`} alt={name} className="w-8 h-8" />
                </button>
              );
            })}
          </div>
        </>
      )}
      {kind !== "stickers" && (
        <>
          <p className="text-xs text-ink-soft mb-2">Frills</p>
          <div className="grid grid-cols-2 gap-2">
            {FRILLS.map((f) => {
              const name = f.id.replace("frills/", "").replace(".svg", "");
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-label={`Add ${f.label} frill`}
                  onClick={() => addFrill(f.id, f.edge)}
                  className="rounded-md border-2 border-black/5 bg-cream p-2 hover:border-rose-deep transition flex items-center gap-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/assets/${f.id}`} alt={name} className="w-6 h-6 flex-shrink-0" />
                  <span className="text-xs font-semibold">{f.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
