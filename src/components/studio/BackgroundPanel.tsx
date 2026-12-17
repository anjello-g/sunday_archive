"use client";

import { useState } from "react";
import { Chip } from "@/components/ui/Chip";
import type { Overlay, TemplateBackground } from "@/types";

interface BackgroundPanelProps {
  // The EFFECTIVE background (template + user override merged), not the raw
  // template. This lets the panel show the user's current color/pattern choice.
  background: TemplateBackground;
  onChange: (bg: TemplateBackground) => void;
}

const SWATCHES = [
  "#FBF7F2", "#FFFDF9", "#F8C9D4", "#E6DBF5", "#FBE9A7",
  "#D8EDE0", "#CFE3F1", "#14213D", "#1B1B1B", "#2B2B2E",
  "#FBDDE3", "#FFF3F5", "#EAF2F7", "#3E5C80", "#2F4A3A",
  "#F7E7E8", "#FFF6F8", "#F4F8FC", "#7A5A47", "#E9DFCF",
];

const PATTERN_IDS = [
  "polka-dots", "gingham", "checker", "stripes", "tiny-dots",
  "plaid", "neon-grid", "stars-night", "paper-grain", "denim-lines",
  "snowfall", "candy-stripe", "falling-leaves",
];

export function BackgroundPanel({ background: bg, onChange }: BackgroundPanelProps) {
  const [tab, setTab] = useState<"solid" | "pattern" | "gradient">("solid");

  const setBase = (color: string) => {
    // When changing the base color, keep existing overlays but update the
    // secondaryColor of any pattern overlay to match the new base.
    const overlays = bg.overlays.map((o) =>
      o.type === "pattern" ? { ...o, secondaryColor: color } : o
    );
    onChange({ base: color, overlays });
  };

  const setPattern = (pattern: string) => {
    const existingPattern = bg.overlays.find((o) => o.type === "pattern");
    const overlay: Overlay = {
      type: "pattern",
      pattern,
      color: existingPattern?.color || "#FFFFFF",
      secondaryColor: bg.base,
      scale: existingPattern?.scale ?? 1,
      opacity: 1,
    };
    onChange({ ...bg, overlays: [overlay] });
  };

  const setGradient = (kind: "linear-gradient" | "radial-gradient") => {
    const overlay: Overlay = {
      type: kind,
      angle: kind === "linear-gradient" ? 90 : undefined,
      cx: kind === "radial-gradient" ? 0.5 : undefined,
      cy: kind === "radial-gradient" ? 0.3 : undefined,
      radius: kind === "radial-gradient" ? 0.7 : undefined,
      stops: [["#FFFFFF", 0], ["#000000", 1]],
    };
    onChange({ ...bg, overlays: [overlay] });
  };

  const currentPattern = bg.overlays.find((o) => o.type === "pattern")?.pattern;

  return (
    <div>
      <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar">
        <Chip active={tab === "solid"} onClick={() => setTab("solid")}>Solid</Chip>
        <Chip active={tab === "pattern"} onClick={() => setTab("pattern")}>Pattern</Chip>
        <Chip active={tab === "gradient"} onClick={() => setTab("gradient")}>Gradient</Chip>
      </div>

      {tab === "solid" && (
        <div>
          <p className="text-xs text-ink-soft mb-2">Base colour</p>
          <div className="grid grid-cols-5 gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Use colour ${c}`}
                onClick={() => setBase(c)}
                className="aspect-square rounded-md border-2 transition hover:scale-105"
                style={{
                  background: c,
                  borderColor: bg.base.toLowerCase() === c.toLowerCase() ? "var(--c-rose-deep)" : "rgba(43,39,36,0.1)",
                  boxShadow: bg.base.toLowerCase() === c.toLowerCase() ? "0 0 0 2px rgba(140,74,92,0.2)" : "none",
                }}
              />
            ))}
          </div>
          <label className="block mt-3 text-xs text-ink-soft">Custom</label>
          <input
            type="color"
            value={bg.base}
            onChange={(e) => setBase(e.target.value)}
            className="mt-1 w-full h-9 rounded cursor-pointer"
            aria-label="Custom base colour"
          />
        </div>
      )}

      {tab === "pattern" && (
        <div>
          <p className="text-xs text-ink-soft mb-2">Pattern</p>
          <div className="grid grid-cols-2 gap-2">
            {PATTERN_IDS.map((p) => (
              <button
                key={p}
                type="button"
                aria-label={`Use pattern ${p}`}
                onClick={() => setPattern(p)}
                className="rounded-md overflow-hidden border-2 h-14 relative transition hover:scale-105"
                style={{
                  borderColor: currentPattern === p ? "var(--c-rose-deep)" : "rgba(43,39,36,0.1)",
                }}
              >
                <div
                  className="absolute inset-0"
                  style={{ backgroundImage: `url(/assets/patterns/${p}.svg)`, backgroundSize: "auto" }}
                />
                <span className="absolute bottom-0 left-0 right-0 text-[10px] text-white bg-black/60 px-1 py-0.5 text-center">
                  {p}
                </span>
              </button>
            ))}
          </div>
          {/* Pattern color editor */}
          {currentPattern && (
            <div className="mt-3 p-2 rounded-md bg-milk/50">
              <p className="text-xs text-ink-soft mb-1">Pattern colour</p>
              <input
                type="color"
                value={bg.overlays.find((o) => o.type === "pattern")?.color || "#FFFFFF"}
                onChange={(e) => {
                  const overlays = bg.overlays.map((o) =>
                    o.type === "pattern" ? { ...o, color: e.target.value } : o
                  );
                  onChange({ ...bg, overlays });
                }}
                className="w-full h-8 rounded cursor-pointer"
                aria-label="Pattern colour"
              />
            </div>
          )}
        </div>
      )}

      {tab === "gradient" && (
        <div className="flex flex-col gap-2">
          <button type="button" className="btn-secondary justify-start" onClick={() => setGradient("linear-gradient")}>
            Linear gradient
          </button>
          <button type="button" className="btn-secondary justify-start" onClick={() => setGradient("radial-gradient")}>
            Radial gradient
          </button>
          <p className="text-xs text-ink-soft mt-2">Tip: edit stops from the properties sheet once applied.</p>
        </div>
      )}
    </div>
  );
}
