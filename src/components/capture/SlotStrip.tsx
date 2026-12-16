"use client";

// The paper strip with the strip's slots, laid out EXACTLY like the strip the
// renderer will print: the layout's columns × rows grid, every cut in the
// chosen shape's ratio (brief, Capture: "Right: a vertical paper strip with
// 4 slots that fill as shots drop in"; Pick: "tap a slot to clear"). Filled
// slots drop in with the print-out animation.
//
// Pick v2 adds three gestures, all optional:
//   · a ↻ button on a filled slot to retake just that photo;
//   · drag a filled slot onto another to reorder the selection;
//   · long-press a filled slot to zoom it and compare.
// Every gesture also has a button or a keyboard path, so nothing is hold-only.

import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { RotateCcw } from "lucide-react";
import type { PhotoSource } from "@/lib/rendering/renderer";

interface SlotStripProps {
  /** One entry per slot: the shot placed there, or null while empty. */
  slots: Array<PhotoSource | null>;
  /** Columns of the strip's grid (1 = the classic vertical strip). */
  cols?: number;
  /** Photo ratio width/height of one cut — 4/3, 3/4 or 1. Default 4/3. */
  aspect?: number;
  /** When set, tapping a filled slot clears it (Pick). */
  onSlotClick?: (slot: number) => void;
  /** Retake the photo in this slot (the booth starts the timer for it). */
  onSlotRetake?: (slot: number) => void;
  /** Drag a filled slot onto another to reorder the strip. */
  onReorder?: (from: number, to: number) => void;
  /** Long-press a filled slot to zoom it. */
  onSlotHold?: (slot: number) => void;
  className?: string;
}

const LONG_PRESS_MS = 500;
const SLOP_PX = 10;

export function SlotStrip({
  slots,
  cols = 1,
  aspect = 4 / 3,
  onSlotClick,
  onSlotRetake,
  onReorder,
  onSlotHold,
  className = "",
}: SlotStripProps) {
  // The next empty slot breathes, inviting the next shot / placement.
  const nextEmpty = slots.findIndex((s) => !s?.img);
  const drag = useRef<{ from: number; x: number; y: number; moved: boolean } | null>(null);
  const hold = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState<number | null>(null);

  const clearHold = () => {
    if (hold.current !== null) window.clearTimeout(hold.current);
    hold.current = null;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>, i: number) => {
    if (!slots[i]?.img) return;
    if ((e.target as HTMLElement).closest(".slot-retake")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (onSlotHold) {
      clearHold();
      hold.current = window.setTimeout(() => {
        hold.current = null;
        suppressClick.current = true;
        onSlotHold(i);
      }, LONG_PRESS_MS);
    }
    if (onReorder) {
      drag.current = { from: i, x: e.clientX, y: e.clientY, moved: false };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLOP_PX) {
      d.moved = true;
      clearHold();
      setDragging(d.from);
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    clearHold();
    const d = drag.current;
    drag.current = null;
    setDragging(null);
    if (!d || !onReorder || !d.moved) return;
    const target = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-slot-index]");
    const to = target ? Number(target.dataset.slotIndex) : -1;
    if (to >= 0 && to !== d.from) {
      onReorder(d.from, to);
      suppressClick.current = true;
    }
  };

  const onPointerCancel = () => {
    clearHold();
    drag.current = null;
    setDragging(null);
  };

  return (
    <div
      className={`grid gap-2 rounded-card bg-paper p-2 shadow-paper ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      aria-label={onSlotClick ? "Strip slots. Tap a slot to clear it." : "Strip slots"}
    >
      {slots.map((shot, i) => {
        const filled = Boolean(shot?.img);
        const box = `relative w-full overflow-hidden rounded-[8px] ${
          filled ? "border-2 border-ink" : "border-2 border-dashed border-ink/35 bg-paper-deep"
        } ${i === nextEmpty ? "anim-slot-invite" : ""} ${
          filled ? "anim-slot-spring" : ""
        } ${dragging === i ? "opacity-60 scale-105" : ""}`;
        return (
          <div
            key={`${i}-${shot?.img?.src ?? "empty"}`}
            className={box}
            style={{ aspectRatio: String(aspect) } as CSSProperties}
            data-slot-index={i}
            onPointerDown={(e) => onPointerDown(e, i)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          >
            {filled ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={shot!.img!.src}
                alt={`Slot ${i + 1}, filled`}
                className="anim-print-out h-full w-full rounded-[8px] object-cover"
              />
            ) : (
              <span aria-hidden className="t-stamp text-ink-soft">
                {i + 1}
              </span>
            )}
            {onSlotClick && (
              <button
                type="button"
                className="absolute inset-0 h-full w-full cursor-pointer"
                aria-label={
                  filled ? `Slot ${i + 1}, filled. Tap to clear.` : `Slot ${i + 1}, empty`
                }
                onClick={() => {
                  if (suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  onSlotClick(i);
                }}
              />
            )}
            {filled && onSlotRetake && (
              <button
                type="button"
                className="slot-retake"
                aria-label={`Retake slot ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  suppressClick.current = true;
                  onSlotRetake(i);
                }}
              >
                <RotateCcw size={12} aria-hidden />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
