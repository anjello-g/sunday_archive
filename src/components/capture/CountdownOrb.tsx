"use client";

import type { CSSProperties } from "react";

// The booth's countdown orb: a dotted track with a ring that fills through the
// second, the big numeral popping on each tick, and a stamped cue under the
// dial ("get ready" … "smile!"). The dial is keyed by the second, so both the
// fill and the pop restart on every tick; dots above show progress through the
// whole wait. Over the camera video it wears an ink plate and paper strokes so
// it reads on any frame; on the backdrop surface (the pause clock) it follows
// the current text colour. Reduced motion: the global rule shortens every
// animation, so the ring simply sits full and nothing pops.

type CountdownOrbProps = {
  /** Seconds remaining — the number in the dial. */
  left: number;
  /** Seconds in the whole wait, for the progress dots. Omit to hide the dots. */
  total?: number;
  /** Over the camera video, or on the backdrop surface. */
  tone?: "video" | "surface";
  /** 22 px inline clock (the pause indicator) instead of the big dial. */
  size?: "big" | "small";
  /** The words under the dial. */
  cue?: string | null;
};

const ORB_R = 52;
const ORB_C = 2 * Math.PI * ORB_R;

export function CountdownOrb({ left, total, tone = "video", size = "big", cue }: CountdownOrbProps) {
  // The last second runs hot: the ring turns tomato (see globals additions).
  const urgent = size === "big" && left === 1;
  const dots = total && total > 1 ? Array.from({ length: total }, (_, i) => i < total - left) : null;
  return (
    <div className="countdown-orb" data-tone={tone} data-size={size} data-urgent={urgent} aria-hidden>
      <span key={left} className="countdown-orb-dial">
        <svg viewBox="0 0 120 120" style={{ "--sa-orb-c": ORB_C } as CSSProperties}>
          <circle className="countdown-orb-track" cx="60" cy="60" r={ORB_R} />
          <circle
            className="countdown-orb-ring"
            cx="60"
            cy="60"
            r={ORB_R}
            strokeDasharray={ORB_C}
            strokeDashoffset={ORB_C}
          />
        </svg>
        {size === "big" && <span className="countdown-orb-num">{left}</span>}
      </span>
      {size === "big" && dots && (
        <span className="countdown-orb-dots">
          {dots.map((done, i) => (
            <span key={i} className={done ? "sa-dot-done" : undefined} />
          ))}
        </span>
      )}
      {size === "big" && cue && (
        <span key={cue} className="anim-slap countdown-orb-cue" style={{ "--slap-rotation": "-2deg" } as CSSProperties}>
          {cue}
        </span>
      )}
    </div>
  );
}
