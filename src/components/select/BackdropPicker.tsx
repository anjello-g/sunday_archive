"use client";

// The backdrop colour picker (brief: "Capture and strip preview let the
// person pick a backdrop: blue, blush, sun, mint, ink, paper. Persist in
// prefs."). Swatches are 44 px buttons with a painted dot inside, on a paper
// plate so they read on any backdrop.

import type { CSSProperties } from "react";
import { BACKDROPS, BACKDROP_HEX, useBackdrop, setBackdrop } from "@/lib/backdrop";

export function BackdropPicker({ className = "" }: { className?: string }) {
  const backdrop = useBackdrop();
  return (
    <div
      role="group"
      aria-label="Backdrop colour"
      className={`flex w-fit flex-none items-center gap-1 rounded-full border-2 border-ink bg-paper px-2.5 py-1 ${className}`}
    >
      {/* The word is decoration for sighted users; the group name is read. */}
      <span aria-hidden className="t-stamp mr-1 hidden text-ink-soft min-[480px]:inline">
        Backdrop
      </span>
      {BACKDROPS.map((b) => (
        <button
          key={b.id}
          type="button"
          className="swatch-btn"
          aria-pressed={backdrop === b.id}
          aria-label={`${b.label} backdrop`}
          onClick={() => setBackdrop(b.id)}
        >
          <span className="swatch-dot" style={{ "--swatch": BACKDROP_HEX[b.id] } as CSSProperties} />
        </button>
      ))}
    </div>
  );
}
