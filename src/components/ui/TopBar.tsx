"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "./IconButton";

interface TopBarProps {
  title: string;
  backHref?: string;
  right?: ReactNode;
  /** Tiny mono caps line above the title — the "oversized word, tiny label" pair. */
  label?: string;
  /**
   * display (default): the screen's one oversized word (Display L).
   * label: a small, quiet title for screens whose big word lives elsewhere.
   */
  size?: "display" | "label";
  /** Handle back yourself instead of navigating to backHref. */
  onBack?: () => void;
  /** Hide the back button (a screen may be the first in its flow). */
  hideBack?: boolean;
  className?: string;
}

export function TopBar({
  title,
  backHref,
  right,
  label,
  size = "display",
  onBack,
  hideBack,
  className = "",
}: TopBarProps) {
  const router = useRouter();
  const goBack = () => {
    if (onBack) onBack();
    else if (backHref) router.push(backHref);
  };
  const hasBack = Boolean(onBack || backHref) && !hideBack;
  return (
    <header className={`topbar items-start ${className}`} role="banner">
      <div className="flex min-w-0 items-start gap-2">
        {hasBack && <IconButton icon={ArrowLeft} label="Back" onClick={goBack} className="mt-1" />}
        <div className="min-w-0">
          {label && <div className="t-stamp text-ink-soft">{label}</div>}
          <h1 className={size === "display" ? "t-display-l" : "t-h2"}>{title}</h1>
        </div>
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}
