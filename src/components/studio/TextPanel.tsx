"use client";

import { useState } from "react";
import { newElementId } from "@/lib/editor/document";
import type { TextElement } from "@/types";

// Text tool: a caption on the strip, set in one of the brand's four faces.

interface TextPanelProps {
  onAddText: (el: TextElement) => void;
}

type BrandFont = "Fraunces" | "Instrument Sans" | "Gaegu" | "DM Mono";

const FONTS: Array<{ id: BrandFont; label: string; size: number; tracking?: number; style?: string }> = [
  { id: "Fraunces", label: "Fraunces", size: 56 },
  { id: "Instrument Sans", label: "Instrument Sans", size: 38, tracking: 0.18 },
  { id: "Gaegu", label: "Gaegu", size: 80 },
  { id: "DM Mono", label: "DM Mono", size: 44, tracking: 0.12 },
];

export function TextPanel({ onAddText }: TextPanelProps) {
  const [text, setText] = useState("a little memory");

  const add = (font: (typeof FONTS)[number]) => {
    onAddText({
      id: newElementId("text"),
      type: "text",
      x: 36,
      y: 1500,
      width: 528,
      height: 240,
      align: "center",
      text,
      fontFamily: font.id,
      fontWeight: font.id === "Gaegu" ? 700 : 600,
      fontSize: font.size,
      letterSpacing: font.tracking ?? 0,
      color: "#1B1A17",
      locked: false,
      visible: true,
    });
  };

  // Date stamp preset: today's date in Gaegu, e.g. "Sun 14 Dec 2026".
  const addDateStamp = () => {
    const now = new Date();
    const weekday = now.toLocaleDateString("en-GB", { weekday: "short" });
    const month = now.toLocaleDateString("en-GB", { month: "short" });
    const stamp = `${weekday} ${now.getDate()} ${month} ${now.getFullYear()}`;
    onAddText({
      id: newElementId("text"),
      type: "text",
      x: 36,
      y: 1560,
      width: 260,
      height: 110,
      align: "left",
      text: stamp,
      fontFamily: "Gaegu",
      fontWeight: 700,
      fontSize: 48,
      letterSpacing: 0,
      color: "#1B1A17",
      locked: false,
      visible: true,
    });
  };

  return (
    <div>
      <label className="block text-xs text-ink-soft mb-1">Caption</label>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        className="w-full rounded-md border border-black/10 bg-cream px-3 py-2 text-sm"
        aria-label="Caption text"
      />
      <p className="text-[10px] text-ink-soft mt-1">
        Tip: type <code className="bg-milk px-1 rounded">{"{{date}}"}</code> for today&apos;s date (MM.DD.YY)
      </p>
      <p className="text-xs text-ink-soft mt-3 mb-2">Pick a font to add</p>
      <div className="flex flex-col gap-2">
        {FONTS.map((font) => (
          <button key={font.id} type="button" className="btn-secondary justify-start" onClick={() => add(font)}>
            <span
              style={{
                fontFamily:
                  font.id === "Fraunces"
                    ? "var(--font-display)"
                    : font.id === "Instrument Sans"
                    ? "var(--font-ui)"
                    : font.id === "Gaegu"
                    ? "var(--font-hand)"
                    : "var(--font-mono)",
                fontSize: font.id === "Gaegu" ? 22 : font.id === "Fraunces" ? 18 : 15,
                letterSpacing: font.tracking ? "0.18em" : undefined,
              }}
            >
              {font.label}
            </span>
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-soft mt-3 mb-2">Or a date stamp</p>
      <button type="button" className="btn-secondary justify-start" onClick={addDateStamp}>
        <span style={{ fontFamily: "var(--font-hand)", fontSize: 22 }}>Sun 14 Dec 2026</span>
      </button>
    </div>
  );
}
