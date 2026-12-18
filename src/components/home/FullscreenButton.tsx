"use client";

// The Maximize / Minimize button for the Home header and the event-mode staff
// card. Hidden until hydration (support is a window question), hidden where
// the Fullscreen API does not exist (iPhone Safari) and when the app already
// runs installed — an installed app is full screen on its own.

import { Maximize2, Minimize2 } from "lucide-react";
import { IconButton, type IconButtonVariant } from "@/components/ui/IconButton";
import { fullscreenSupported, isStandalone, toggleFullscreen, useFullscreen } from "@/lib/display/fullscreen";
import { useHydrated } from "@/lib/useHydrated";

export function FullscreenButton({ variant = "paper" }: { variant?: IconButtonVariant }) {
  // Support is a window question: render nothing until hydrated (the server
  // has no window and the tree must match), then decide once per render.
  const hydrated = useHydrated();
  const active = useFullscreen();
  if (!hydrated) return null;
  if (!fullscreenSupported() || isStandalone()) return null;
  return (
    <IconButton
      icon={active ? Minimize2 : Maximize2}
      label={active ? "Leave full screen" : "Full screen"}
      variant={variant}
      onClick={() => void toggleFullscreen()}
    />
  );
}
