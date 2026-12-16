"use client";

import type { ReactNode } from "react";

interface SwitchProps {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  disabled?: boolean;
}

/** 52 x 32 pill switch: blue when on. Its hit area is 44 px tall. */
export function Switch({ on, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      data-on={on ? "true" : "false"}
      aria-checked={on ? "true" : "false"}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
    />
  );
}
