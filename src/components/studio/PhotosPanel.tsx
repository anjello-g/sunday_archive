"use client";

// Photos tool: the strip's slots and the booth's reel of shots. Tap a slot,
// then a shot, to print that shot in the slot. Photos are never deleted here —
// the reel keeps every shot of the session.

import { useState } from "react";
import { getShapeRatio } from "@/lib/layouts";
import type { PhotoSource } from "@/lib/rendering/renderer";

interface PhotosPanelProps {
  cuts: number;
  photos: PhotoSource[];
  shots: PhotoSource[];
  shapeId: "landscape" | "portrait" | "square";
  onUpdatePhoto: (index: number, photo: PhotoSource) => void;
}

export function PhotosPanel({ cuts, photos, shots, shapeId, onUpdatePhoto }: PhotosPanelProps) {
  const [slot, setSlot] = useState(0);
  const ratio = getShapeRatio(shapeId);
  const thumbStyle = { aspectRatio: String(ratio) };
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="t-label mb-2">Strip slots</p>
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: cuts }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlot(i)}
              aria-pressed={slot === i}
              aria-label={`Slot ${i + 1}`}
              className={`relative overflow-hidden rounded-input border-2 ${
                slot === i ? "border-blue" : "border-ink/15"
              }`}
            >
              {photos[i]?.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos[i].img!.src} alt="" className="w-full object-cover" style={thumbStyle} />
              ) : (
                <span className="t-stamp grid w-full place-items-center bg-paper-deep text-ink-soft" style={thumbStyle}>
                  {i + 1}
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="t-stamp mt-2 text-ink-soft">Slot {slot + 1} selected</p>
      </div>
      <div>
        <p className="t-label mb-2">Booth reel ({shots.length} shots)</p>
        <div className="grid grid-cols-3 gap-2">
          {shots.map((shot, i) => (
            <button
              key={shot.img?.src ?? i}
              type="button"
              aria-label={`Use shot ${i + 1} in slot ${slot + 1}`}
              onClick={() => onUpdatePhoto(slot, shot)}
              className="overflow-hidden rounded-input border-2 border-ink/15 transition hover:border-blue"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot.img?.src} alt="" className="w-full object-cover" style={thumbStyle} loading="lazy" />
            </button>
          ))}
        </div>
        <p className="t-stamp mt-2 text-ink-soft">Tap a shot to print it in the selected slot.</p>
      </div>
    </div>
  );
}
