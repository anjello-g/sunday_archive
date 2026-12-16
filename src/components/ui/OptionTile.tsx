"use client";

import type { ReactNode } from "react";

interface OptionTileProps {
  selected?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}

/** Small choice card (layouts, shapes): 2 px ink border, blue when selected. */
export function OptionTile({
  selected,
  onClick,
  ariaLabel,
  children,
  disabled,
  className = "",
}: OptionTileProps) {
  return (
    <button
      type="button"
      className={`option-tile ${className}`}
      data-selected={selected ? "true" : "false"}
      aria-pressed={selected ? "true" : "false"}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
