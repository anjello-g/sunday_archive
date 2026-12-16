"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./IconButton";

interface BottomSheetProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  /** Tiny mono caps line above the title. */
  label?: string;
  children: ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Sheet from the bottom edge, radius 28, on cloud paper. */
export function BottomSheet({ open, onClose, title, label, children }: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
      // Keep keyboard focus inside the sheet while it is open.
      if (e.key === "Tab" && sheetRef.current) {
        const items = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    // Hold the page behind still.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const prevFocus = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end">
      <button
        type="button"
        className="absolute inset-0 h-full w-full bg-ink/30"
        aria-label="Close sheet"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={sheetRef}
        className="bottom-sheet mx-auto w-full max-w-[640px] outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
      >
        {/* The head never scrolls away: on a phone the settings sheet is
            taller than the screen, and the Close button has to stay in
            reach. The body below it is what scrolls. */}
        <div className="sheet-head mb-3 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {label && <div className="t-stamp text-ink-soft">{label}</div>}
            {title && (
              <h2 id={titleId} className="t-h2">
                {title}
              </h2>
            )}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
