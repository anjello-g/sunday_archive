"use client";

import { useEffect, useState } from "react";
import type { AnyElement, TextElement, PhotoSlotElement, StickerElement, FrillElement } from "@/types";

interface PropertiesPanelProps {
  element: AnyElement | null;
  onUpdate: (patch: Partial<AnyElement>) => void;
  onClose?: () => void;
}

const FONT_OPTIONS = [
  { label: "Caveat", value: "Caveat" },
  { label: "Playfair Display", value: "Playfair Display" },
  { label: "Manrope", value: "Manrope" },
];

const FILTERS: Array<{ id: "none" | "warm" | "film" | "bw" | "soft"; label: string }> = [
  { id: "none", label: "None" },
  { id: "warm", label: "Warm" },
  { id: "film", label: "Film" },
  { id: "bw", label: "B&W" },
  { id: "soft", label: "Soft" },
];

const FRILL_EDGES: Array<{ id: FrillElement["edge"]; label: string }> = [
  { id: "top", label: "Top" },
  { id: "bottom", label: "Bottom" },
  { id: "sides", label: "Sides" },
  { id: "frame", label: "Frame" },
];

export function PropertiesPanel({ element, onUpdate, onClose }: PropertiesPanelProps) {
  if (!element) {
    return (
      <p className="text-xs text-ink-soft px-3 py-4">Tap an element on the canvas to edit its properties.</p>
    );
  }

  const isText = element.type === "text";
  const isPhoto = element.type === "photo-slot";
  const isSticker = element.type === "sticker";
  // A frill lies along an edge of the strip: it is not moved or turned, only
  // its edge, its strength or its asset can change.
  const isFrill = element.type === "frill";

  return (
    <div className="flex flex-col gap-3 px-3 py-3">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-ink-soft">{element.type}</p>
        {onClose && (
          <button type="button" className="btn-ghost px-2" aria-label="Close properties" onClick={onClose}>✕</button>
        )}
      </div>

      {/* Common: opacity, rotation */}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Opacity">
          <input
            type="range" min={0} max={1} step={0.05}
            value={element.opacity ?? 1}
            onChange={(e) => onUpdate({ opacity: parseFloat(e.target.value) })}
            aria-label="Opacity"
          />
        </Field>
        {!isFrill && (
        <Field label={`Rotation ${Math.round(element.rotation ?? 0)}°`}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              className="btn-ghost"
              aria-label="Rotate left 5°"
              onClick={() => onUpdate({ rotation: (element.rotation ?? 0) - 5 })}
              style={{ minWidth: 32, minHeight: 32, padding: 0, border: "1px solid rgba(43,39,36,0.15)", borderRadius: 6 }}
            >
              ↺
            </button>
            <input
              type="range" min={-180} max={180} step={1}
              value={element.rotation ?? 0}
              onChange={(e) => onUpdate({ rotation: parseFloat(e.target.value) })}
              aria-label="Rotation"
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn-ghost"
              aria-label="Rotate right 5°"
              onClick={() => onUpdate({ rotation: (element.rotation ?? 0) + 5 })}
              style={{ minWidth: 32, minHeight: 32, padding: 0, border: "1px solid rgba(43,39,36,0.15)", borderRadius: 6 }}
            >
              ↻
            </button>
          </div>
        </Field>
        )}
      </div>

      {isSticker && <StickerProps el={element as StickerElement} onUpdate={onUpdate} />}
      {isText && <TextProps el={element as TextElement} onUpdate={onUpdate} />}
      {isPhoto && <PhotoProps el={element as PhotoSlotElement} onUpdate={onUpdate} />}
      {isFrill && <FrillProps el={element as FrillElement} onUpdate={onUpdate} />}
    </div>
  );
}

// Which edge of the strip a frill lies along. Each chip is a 44 px target.
function FrillProps({ el, onUpdate }: { el: FrillElement; onUpdate: (p: Partial<FrillElement>) => void }) {
  const edge = el.edge ?? "sides";
  return (
    <Field label="Edge">
      <div className="grid grid-cols-4 gap-2">
        {FRILL_EDGES.map((e) => (
          <button
            key={e.id}
            type="button"
            aria-label={`${e.label} edge`}
            aria-pressed={edge === e.id}
            onClick={() => onUpdate({ edge: e.id })}
            className={`text-[12px] py-2 min-h-[44px] rounded-md border-2 ${edge === e.id ? "border-rose-deep bg-blush/30" : "border-black/5 bg-cream"}`}
          >
            {e.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-wider text-ink-soft mb-1">{label}</span>
      {children}
    </label>
  );
}

function StickerProps({ el, onUpdate }: { el: StickerElement; onUpdate: (p: Partial<StickerElement>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Width">
        <input type="number" value={Math.round(el.width ?? 100)} onChange={(e) => onUpdate({ width: parseFloat(e.target.value) })} aria-label="Width" />
      </Field>
      <Field label="Height">
        <input type="number" value={Math.round(el.height ?? 100)} onChange={(e) => onUpdate({ height: parseFloat(e.target.value) })} aria-label="Height" />
      </Field>
    </div>
  );
}

function TextProps({ el, onUpdate }: { el: TextElement; onUpdate: (p: Partial<TextElement>) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Field label="Text">
        <textarea
          rows={2}
          value={el.text}
          onChange={(e) => onUpdate({ text: e.target.value })}
          className="w-full rounded-md border border-black/10 bg-cream px-3 py-2 text-sm"
          aria-label="Text"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Font">
          <select
            value={el.fontFamily}
            onChange={(e) => onUpdate({ fontFamily: e.target.value })}
            className="w-full rounded-md border border-black/10 bg-cream px-2 py-2 text-sm"
            aria-label="Font family"
          >
            {FONT_OPTIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </Field>
        <Field label="Size">
          <input type="number" value={el.fontSize ?? 60} onChange={(e) => onUpdate({ fontSize: parseFloat(e.target.value) })} aria-label="Font size" />
        </Field>
        <Field label="Colour">
          <input type="color" value={el.color || "#2B2724"} onChange={(e) => onUpdate({ color: e.target.value })} aria-label="Text colour" />
        </Field>
        <Field label="Align">
          <select
            value={el.align || "center"}
            onChange={(e) => onUpdate({ align: e.target.value as "left" | "center" | "right" })}
            className="w-full rounded-md border border-black/10 bg-cream px-2 py-2 text-sm"
            aria-label="Alignment"
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </Field>
        <Field label="Weight">
          <input type="number" value={el.fontWeight ?? 500} step={100} onChange={(e) => onUpdate({ fontWeight: parseFloat(e.target.value) })} aria-label="Weight" />
        </Field>
        <Field label="Letter spacing">
          <input type="number" step={0.01} value={el.letterSpacing ?? 0} onChange={(e) => onUpdate({ letterSpacing: parseFloat(e.target.value) })} aria-label="Letter spacing" />
        </Field>
      </div>
    </div>
  );
}

function PhotoProps({ el, onUpdate }: { el: PhotoSlotElement; onUpdate: (p: Partial<PhotoSlotElement>) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Field label="Filter">
        <div className="grid grid-cols-5 gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`text-[11px] py-2 rounded-md border-2 ${(el.filter || "none") === f.id ? "border-rose-deep bg-blush/30" : "border-black/5 bg-cream"}`}
              aria-pressed={(el.filter || "none") === f.id}
              onClick={() => onUpdate({ filter: f.id })}
            >
              {f.label}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Zoom">
          <input type="number" step={0.1} value={el.zoom ?? 1} onChange={(e) => onUpdate({ zoom: parseFloat(e.target.value) })} aria-label="Zoom" />
        </Field>
        <Field label="Pan X">
          <input type="number" step={0.05} value={el.panX ?? 0} onChange={(e) => onUpdate({ panX: parseFloat(e.target.value) })} aria-label="Pan X" />
        </Field>
        <Field label="Pan Y">
          <input type="number" step={0.05} value={el.panY ?? 0} onChange={(e) => onUpdate({ panY: parseFloat(e.target.value) })} aria-label="Pan Y" />
        </Field>
        <Field label="Border">
          <input type="color" value={el.borderColor || "#FFFDF9"} onChange={(e) => onUpdate({ borderColor: e.target.value })} aria-label="Border colour" />
        </Field>
        <Field label="Width">
          <input type="number" value={el.borderWidth ?? 10} onChange={(e) => onUpdate({ borderWidth: parseFloat(e.target.value) })} aria-label="Border width" />
        </Field>
        <Field label="Radius">
          <input type="number" value={el.cornerRadius ?? 32} onChange={(e) => onUpdate({ cornerRadius: parseFloat(e.target.value) })} aria-label="Corner radius" />
        </Field>
      </div>
      {/* Photo rotation slider — matches the common rotation control. */}
      <Field label={`Photo rotation ${Math.round(el.rotation ?? 0)}°`}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            aria-label="Rotate left 5°"
            onClick={() => onUpdate({ rotation: (el.rotation ?? 0) - 5 })}
            style={{ minWidth: 32, minHeight: 32, padding: 0, border: "1px solid rgba(43,39,36,0.15)", borderRadius: 6, background: "var(--c-cream)", cursor: "pointer" }}
          >
            ↺
          </button>
          <input
            type="range" min={-180} max={180} step={1}
            value={el.rotation ?? 0}
            onChange={(e) => onUpdate({ rotation: parseFloat(e.target.value) })}
            aria-label="Photo rotation"
            style={{ flex: 1 }}
          />
          <button
            type="button"
            aria-label="Rotate right 5°"
            onClick={() => onUpdate({ rotation: (el.rotation ?? 0) + 5 })}
            style={{ minWidth: 32, minHeight: 32, padding: 0, border: "1px solid rgba(43,39,36,0.15)", borderRadius: 6, background: "var(--c-cream)", cursor: "pointer" }}
          >
            ↻
          </button>
        </div>
      </Field>
    </div>
  );
}
