"use client";

import { Timer } from "lucide-react";

// The on-screen timer: one pill beside the shutter that cycles 3s → 5s → 10s →
// Off. The number pops on every change (mini-interaction). The full list also
// lives in the shooting-settings sheet and on /settings.

export const TIMER_STEPS = [3, 5, 10, 0] as const;

interface TimerPillProps {
  seconds: number;
  onChange: (next: number) => void;
  disabled?: boolean;
}

export function TimerPill({ seconds, onChange, disabled }: TimerPillProps) {
  const cycle = () => {
    const i = (TIMER_STEPS as readonly number[]).indexOf(seconds);
    onChange(TIMER_STEPS[(i + 1) % TIMER_STEPS.length]);
  };
  const spoken = seconds === 0 ? "off" : `${seconds} seconds`;
  return (
    <button
      type="button"
      className="chip timer-pill h-11"
      disabled={disabled}
      onClick={cycle}
      aria-label={`Timer ${spoken}. Tap to change.`}
    >
      <Timer size={16} aria-hidden />
      <span key={seconds} className="anim-pop inline-flex font-mono">
        {seconds === 0 ? "Off" : `${seconds}s`}
      </span>
    </button>
  );
}
