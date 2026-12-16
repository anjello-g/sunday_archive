"use client";

// The three step cards of Select (brief: "Left rail: three step cards
// (Layout, Shape, Style) that collapse after choice."). A card that is open
// shows its options; after a choice it collapses to a one-line summary and
// the next step opens. Tapping a collapsed card opens it again.

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Tape } from "@/components/ui/Card";
import { LayoutMini } from "./LayoutMini";
import { LAYOUT_LIST, SHAPE_LIST } from "@/lib/layouts";
import { FAMILY_MAP, familyOf } from "@/lib/templates";
import type { LayoutId, ShapeId, TemplateFile } from "@/types";

export type Step = 1 | 2 | 3;
export type Done = [boolean, boolean, boolean];

const LAYOUT_NAME: Record<LayoutId, string> = {
  "1x1": "1 by 1",
  "2x1": "2 by 1",
  "3x1": "3 by 1",
  "4x1": "4 by 1",
  "2x2": "2 by 2",
  "2x3": "2 by 3",
  "4x2": "4 by 2",
};

const LAYOUT_SHORT: Record<LayoutId, string> = {
  "1x1": "1×1",
  "2x1": "2×1",
  "3x1": "3×1",
  "4x1": "4×1",
  "2x2": "2×2",
  "2x3": "2×3",
  "4x2": "4×2",
};

// The one-line hint under the shape options, per shape.
const SHAPE_HINT: Record<ShapeId, string> = {
  landscape: "Photos are always 4:3, like a photo booth.",
  portrait: "Tall 3:4 cuts — the strip grows to keep every photo big.",
  square: "Square 1:1 cuts — a tidy grid of little albums.",
};

// A miniature of one cut in the shape's ratio: landscape is a wide little
// frame, portrait a tall one, square a tidy box.
function ShapeMini({ ratio, inverse = false }: { ratio: [number, number]; inverse?: boolean }) {
  const [rw, rh] = ratio;
  const max = 30;
  const w = rw >= rh ? max : Math.round((rw / rh) * max);
  const h = rh > rw ? max : Math.round((rh / rw) * max);
  return (
    <span
      aria-hidden
      className={`grid flex-none place-items-center rounded-[6px] p-1 ${inverse ? "bg-paper/25" : "bg-ink/10"}`}
      style={{ width: w + 8, height: h + 8 }}
    >
      <span className={`h-full w-full rounded-[3px] ${inverse ? "bg-paper" : "bg-ink-soft"}`} />
    </span>
  );
}

interface StepCardsProps {
  open: Step | null;
  done: Done;
  layoutId: LayoutId;
  shapeId: ShapeId;
  template: TemplateFile;
  onOpen: (step: Step | null) => void;
  onLayout: (id: LayoutId) => void;
  onShape: (id: ShapeId) => void;
}

export function StepCards({ open, done, layoutId, shapeId, template, onOpen, onLayout, onShape }: StepCardsProps) {
  const cuts = LAYOUT_LIST.find((l) => l.id === layoutId)?.cuts ?? 4;
  const shape = SHAPE_LIST.find((s) => s.id === shapeId) ?? SHAPE_LIST[0];
  const summaries: [string, string, string] = [
    `${cuts} cuts, ${LAYOUT_SHORT[layoutId]}`,
    `${shape.ratio[0]}:${shape.ratio[1]}`,
    template.name,
  ];
  return (
    <div className="flex flex-col gap-3">
      <StepCard step={1} title="Layout" open={open === 1} done={done[0]} summary={summaries[0]} onOpen={onOpen}>
        <div className="grid grid-cols-3 items-end gap-2">
          {LAYOUT_LIST.map((layout) => {
            const active = layout.id === layoutId;
            return (
              <button
                key={layout.id}
                type="button"
                className="option-tile w-full"
                data-selected={active}
                aria-pressed={active}
                aria-label={`Layout ${LAYOUT_NAME[layout.id]}, ${layout.cuts} cuts`}
                onClick={() => onLayout(layout.id)}
              >
                <LayoutMini layoutId={layout.id} inverse={active} />
                <span>
                  {layout.cuts} cut{layout.cuts > 1 ? "s" : ""}
                </span>
              </button>
            );
          })}
        </div>
      </StepCard>

      <StepCard step={2} title="Shape" open={open === 2} done={done[1]} summary={summaries[1]} onOpen={onOpen}>
        <div className="flex flex-wrap gap-2">
          {SHAPE_LIST.map((s) => {
            const active = s.id === shapeId;
            return (
              <button
                key={s.id}
                type="button"
                className="option-tile h-auto flex-row gap-2 py-3"
                data-selected={active}
                aria-pressed={active}
                aria-label={`Shape ${s.label.toLowerCase()}, ${s.ratio[0]} to ${s.ratio[1]}`}
                onClick={() => onShape(s.id)}
              >
                <ShapeMini ratio={s.ratio} inverse={active} />
                <span className="text-left">
                  <span className="block">{s.label}</span>
                  <span className={`block font-normal ${active ? "" : "text-ink-soft"}`}>
                    {s.ratio[0]}:{s.ratio[1]}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="t-label mt-3 text-ink-soft">{SHAPE_HINT[shapeId]}</p>
      </StepCard>

      <StepCard step={3} title="Style" open={open === 3} done={done[2]} summary={summaries[2]} onOpen={onOpen}>
        <p className="t-label">{template.name}</p>
        <p className="t-stamp text-blue">{FAMILY_MAP[familyOf(template)].label} family</p>
        <p className="t-label mt-3 text-ink-soft">Pick a roll from the style wall.</p>
      </StepCard>
    </div>
  );
}

interface StepCardProps {
  step: Step;
  title: string;
  open: boolean;
  done: boolean;
  summary: string;
  onOpen: (step: Step | null) => void;
  children: ReactNode;
}

function StepCard({ step, title, open, done, summary, onOpen, children }: StepCardProps) {
  return (
    <div className={`card relative ${open ? "p-4" : "px-4 py-2"}`}>
      {open && <Tape colour="sun" rotation={2} />}
      <button
        type="button"
        className="flex min-h-12 w-full items-center gap-3 text-left"
        aria-expanded={open}
        onClick={() => onOpen(open ? null : step)}
      >
        <span
          className={`flex h-7 w-7 flex-none items-center justify-center rounded-full border-2 border-ink ${
            done ? "bg-blue text-paper" : "bg-paper text-ink"
          }`}
        >
          {done ? (
            <Check size={16} strokeWidth={2.5} aria-hidden />
          ) : (
            <span className="t-stamp">{step}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="t-stamp block text-blue">{done ? "Done" : `Step ${step}`}</span>
          <span className="t-label block">{title}</span>
        </span>
        {!open && (
          <span className="t-label shrink-0 truncate text-ink-soft" title={summary}>
            {summary}
          </span>
        )}
      </button>
      {open && <div className="mt-4">{children}</div>}
    </div>
  );
}
