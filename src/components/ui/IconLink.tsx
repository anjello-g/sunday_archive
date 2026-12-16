"use client";

import { forwardRef } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export type IconLinkVariant = "paper" | "ink";

interface IconLinkProps {
  href: string;
  icon: LucideIcon;
  /** Icon only, so it always needs an accessible name. */
  label: string;
  /** paper: sticker that reads on the blue curtain. ink: on the ink dock. */
  variant?: IconLinkVariant;
  size?: number;
  className?: string;
}

// Written out in full on purpose: Tailwind only keeps a component-layer rule
// whose class name appears literally in the source.
const VARIANT_CLASS: Record<IconLinkVariant, string> = {
  paper: "icon-btn-paper",
  ink: "icon-btn-ink",
};

/** 44 x 44 round icon button that navigates, for places a button cannot go. */
export const IconLink = forwardRef<HTMLAnchorElement, IconLinkProps>(
  ({ href, icon: Icon, label, variant = "paper", size = 24, className = "" }, ref) => {
    return (
      <Link ref={ref} href={href} className={`icon-btn ${VARIANT_CLASS[variant]} ${className}`} aria-label={label}>
        <Icon size={size} strokeWidth={1.75} aria-hidden />
      </Link>
    );
  }
);
IconLink.displayName = "IconLink";
