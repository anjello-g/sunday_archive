"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FolderOpen, MoreHorizontal, Settings, type LucideIcon } from "lucide-react";
import { IconButton, type IconButtonVariant } from "./IconButton";

export interface IconMenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
}

interface IconMenuProps {
  /** Defaults to Strip Wall and Settings, as before. */
  items?: IconMenuItem[];
  label?: string;
  variant?: IconButtonVariant;
}

/** 44 px round "more" button that opens a small paper menu. */
export function IconMenu({ items, label = "Open menu", variant = "default" }: IconMenuProps) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const menu: IconMenuItem[] = items ?? [
    { label: "Strip Wall", icon: FolderOpen, onSelect: () => router.push("/projects") },
    { label: "Settings", icon: Settings, onSelect: () => router.push("/settings") },
  ];
  return (
    <div className="relative inline-flex">
      <IconButton
        icon={MoreHorizontal}
        label={label}
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open ? "true" : "false"}
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <div className="fixed inset-0 z-40" role="menu" aria-label="More">
          <button
            type="button"
            className="absolute inset-0 h-full w-full cursor-default"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
          />
          <div className="card absolute right-3 top-3 min-w-[220px] p-2">
            {menu.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  className="flex min-h-tap w-full items-center gap-3 rounded-input px-3 text-left text-ink hover:bg-paper-deep"
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                >
                  {Icon && <Icon size={24} strokeWidth={1.75} aria-hidden />}
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
