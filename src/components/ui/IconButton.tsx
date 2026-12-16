"use client";

import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

export type IconButtonVariant = "default" | "paper" | "ink";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  /** The button shows an icon only, so it always needs an accessible name. */
  label: string;
  /** default: quiet, on paper. paper: sticker that reads on the blue curtain.
   *  ink: on the ink dock. */
  variant?: IconButtonVariant;
  /** Selected tool: a sun dot under the icon (Studio dock). */
  selected?: boolean;
  /** Icon edge in px. 24 everywhere (brief: Lucide, 1.75 stroke). */
  size?: number;
  className?: string;
}

/** 44 x 44 round icon button. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    { icon: Icon, label, variant = "default", selected, size = 24, className = "", type = "button", ...rest },
    ref
  ) => {
    const variantClass = variant === "paper" ? "icon-btn-paper" : variant === "ink" ? "icon-btn-ink" : "";
    return (
      <button
        ref={ref}
        type={type}
        className={`icon-btn ${variantClass} ${className}`}
        aria-label={label}
        data-selected={selected ? "true" : "false"}
        aria-pressed={selected === undefined ? undefined : selected ? "true" : "false"}
        {...rest}
      >
        <Icon size={size} strokeWidth={1.75} aria-hidden />
      </button>
    );
  }
);
IconButton.displayName = "IconButton";
