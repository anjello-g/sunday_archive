"use client";

import type { ReactNode } from "react";

interface ChipProps {
  /** Selected chip: blue fill, paper text. */
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/** Die-cut chip: 36 px tall, 2 px ink border, sticker shadow. */
export function Chip({
  active,
  onClick,
  children,
  ariaLabel,
  disabled,
  className = "",
}: ChipProps) {
  return (
    <button
      type="button"
      className={`chip ${className}`}
      data-active={active ? "true" : "false"}
      aria-pressed={active ? "true" : "false"}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
