"use client";

// Miniature of a layout for an option tile: one small block per cut, stacked
// or in a grid as the strip will be. `inverse` is for a selected (blue) tile.

import { LAYOUT_LIST } from "@/lib/layouts";
import type { LayoutId } from "@/types";

export function LayoutMini({ layoutId, inverse = false }: { layoutId: LayoutId; inverse?: boolean }) {
  const layout = LAYOUT_LIST.find((l) => l.id === layoutId);
  if (!layout) return null;
  const single = layout.cols === 1;
  const width = single ? 30 : layout.rows === 3 ? 52 : 56;
  const height = single ? layout.rows * 24 + 8 : layout.rows === 3 ? 68 : 48;
  return (
    <span
      aria-hidden
      className={`grid flex-none gap-[3px] rounded-[6px] p-1 ${
        inverse ? "bg-paper/25" : "bg-ink/10"
      }`}
      style={{
        width,
        height,
        gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: layout.cuts }, (_, i) => (
        <span
          key={i}
          className={`rounded-[3px] ${inverse ? "bg-paper" : "bg-ink-soft"}`}
        />
      ))}
    </span>
  );
}
