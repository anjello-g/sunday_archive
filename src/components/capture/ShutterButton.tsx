"use client";

import type { CSSProperties } from "react";
import { Camera, Square, X } from "lucide-react";

// The big round shutter, now with a timer ring. One tap starts the timer for
// ONE photo; while it counts the same button becomes Cancel and a ring drains
// around it over the whole wait. In opt-in "auto set" mode it is Stop.

const RING_R = 46;
const RING_C = 2 * Math.PI * RING_R;

interface ShutterButtonProps {
  phase: "idle" | "counting" | "shooting";
  /** Auto set is running (the whole set from one tap). */
  running: boolean;
  /** Seconds of the timer; 0 = no timer, the photo is taken at once. */
  seconds: number;
  /** Changes on every new countdown so the ring restarts. */
  ringKey: number;
  /** The camera's exposure is still settling after a start (fix plan item
   *  1): the shutter waits, showing "warming up". Not an error state. */
  warming?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function ShutterButton({ phase, running, seconds, ringKey, warming, disabled, onClick }: ShutterButtonProps) {
  const counting = phase === "counting" && seconds > 0;
  const label = running
    ? "Stop shooting"
    : phase === "counting"
      ? "Cancel timer"
      : phase === "shooting"
        ? "Shooting"
        : warming
          ? "Warming up"
          : seconds > 0
            ? `Start ${seconds} second timer`
            : "Take a shot";
  return (
    <span className="shutter-wrap">
      <svg className="shutter-ring" viewBox="0 0 100 100" aria-hidden>
        <circle className="shutter-ring-track" cx="50" cy="50" r={RING_R} />
        {counting && (
          <circle
            key={ringKey}
            className="shutter-ring-fill"
            cx="50"
            cy="50"
            r={RING_R}
            strokeDasharray={RING_C}
            style={{ "--sa-ring-ms": `${seconds * 1000}ms`, "--sa-ring-c": RING_C } as CSSProperties}
          />
        )}
      </svg>
      <button
        type="button"
        className={`press-and-hold grid h-20 w-20 flex-none place-items-center rounded-full border-[3px] border-ink bg-sun text-ink shadow-sticker transition-transform active:translate-y-[2px] active:scale-[0.94] disabled:opacity-45 ${
          running ? "anim-pulse-ring" : ""
        }`}
        aria-label={label}
        onClick={onClick}
        disabled={disabled || warming}
      >
        {running ? (
          <Square size={24} strokeWidth={1.75} aria-hidden />
        ) : phase === "counting" ? (
          <X size={30} strokeWidth={1.75} aria-hidden />
        ) : (
          <Camera size={30} strokeWidth={1.75} aria-hidden />
        )}
      </button>
    </span>
  );
}
