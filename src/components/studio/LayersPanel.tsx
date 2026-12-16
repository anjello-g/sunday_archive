"use client";

import { Eye, EyeOff, Lock, LockOpen, Copy, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import type { AnyElement } from "@/types";

interface LayersPanelProps {
  elements: AnyElement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onReorder: (id: string, dir: -1 | 1) => void;
}

function layerName(el: AnyElement): string {
  if (el.type === "text") return (el as any).text || "Text";
  if (el.type === "sticker") return ((el as any).asset || "").replace("stickers/", "").replace(".svg", "");
  if (el.type === "frill") return ((el as any).asset || "").replace("frills/", "").replace(".svg", "");
  if (el.type === "image") return "Upload";
  if (el.type === "photo-slot") return `Photo ${(el as any).slotId}`;
  return el.type;
}

export function LayersPanel({
  elements,
  selectedId,
  onSelect,
  onToggleVisible,
  onToggleLocked,
  onDuplicate,
  onDelete,
  onReorder,
}: LayersPanelProps) {
  // Render layers top-first (last element draws on top).
  const ordered = [...elements].reverse();
  return (
    <div className="flex flex-col gap-1 max-h-72 overflow-y-auto">
      {ordered.length === 0 && (
        <p className="text-xs text-ink-soft px-2 py-3">No custom layers yet. Add stickers, text or uploads.</p>
      )}
      {ordered.map((el) => {
        const selected = el.id === selectedId;
        return (
          <div
            key={el.id}
            className={`flex items-center gap-1 rounded-md px-2 py-1.5 ${selected ? "bg-blush/30" : "hover:bg-milk/70"}`}
          >
            <button
              type="button"
              className="flex-1 text-left text-sm truncate"
              onClick={() => onSelect(el.id)}
            >
              {layerName(el)}
            </button>
            <button type="button" className="btn-ghost px-2" aria-label="Toggle visibility" onClick={() => onToggleVisible(el.id)}>
              {el.visible === false ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button type="button" className="btn-ghost px-2" aria-label="Toggle lock" onClick={() => onToggleLocked(el.id)}>
              {el.locked ? <Lock size={14} /> : <LockOpen size={14} />}
            </button>
            <button type="button" className="btn-ghost px-2" aria-label="Move up" onClick={() => onReorder(el.id, 1)}>
              <ArrowUp size={14} />
            </button>
            <button type="button" className="btn-ghost px-2" aria-label="Move down" onClick={() => onReorder(el.id, -1)}>
              <ArrowDown size={14} />
            </button>
            <button type="button" className="btn-ghost px-2" aria-label="Duplicate" onClick={() => onDuplicate(el.id)}>
              <Copy size={14} />
            </button>
            <button type="button" className="btn-ghost px-2" aria-label="Delete" onClick={() => onDelete(el.id)}>
              <Trash2 size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
