"use client";

import type { ReactNode } from "react";

// The print machine on Export. The ticket slides out of its slot in ten
// printer-feed steps, settles, and is released; the stickers slap on after.
// One prop drives all of the motion: data-state (see print-animation.css).
//   warming  – machine idle, ticket still inside, strip not yet "developed"
//   printing – the timeline runs (≈3.7 s)
//   done     – held on the final frame; the button becomes "again"

export type PrintState = "warming" | "printing" | "done";

interface PrintMachineProps {
  state: PrintState;
  counterNo: string;
  /** Tap in "done": retract and print again. */
  onReplay: () => void;
  /** Tap while printing: jump to the end. */
  onSkip: () => void;
  /** The last animation (release) ended: state can move to "done". */
  onFinished: () => void;
  /** The ticket (and its stickers). Mark the strip canvas with className="print-canvas". */
  children: ReactNode;
}

const VENTS = Array.from({ length: 8 }, (_, i) => i);

export function PrintMachine({ state, counterNo, onReplay, onSkip, onFinished, children }: PrintMachineProps) {
  const done = state === "done";
  return (
    <div className="printer" data-state={state}>
      <div className="printer-body">
        <div className="printer-top">
          <span className="t-stamp">Sunday print counter</span>
          <span className="flex items-center gap-2" aria-hidden>
            <span className="printer-display">No. {counterNo}</span>
            <span className="printer-led" />
          </span>
        </div>
        <div className="printer-row">
          <div className="printer-vents" aria-hidden>
            {VENTS.map((i) => (
              <i key={i} />
            ))}
          </div>
          <button
            type="button"
            className="printer-btn"
            onClick={done ? onReplay : onSkip}
            aria-label={done ? "Print again" : "Skip the printing animation"}
          >
            {done ? "again" : "skip"}
          </button>
        </div>
        <div className="printer-slot" aria-hidden />
      </div>

      <div className="printer-feed">
        <div className="printer-ticket">
          <div
            className="ticket-pose"
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget && e.animationName === "sa-release") onFinished();
            }}
          >
            <div aria-hidden className="ticket-perf" />
            {children}
          </div>
        </div>
      </div>

      {/* Announced once: the animation itself is decorative. */}
      <span className="sr-only" role="status">
        {state === "done" ? "Your strip is printed." : "Printing your strip."}
      </span>
    </div>
  );
}
