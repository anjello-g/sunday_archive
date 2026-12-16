"use client";

// The style rolls (brief: "Right: style rolls grouped by family, horizontal
// scroll, 'New' badges."). One row per family; each row scrolls sideways.
// Every roll is the renderer's output for that template in the chosen layout,
// filled with the sample portraits, and is sized from its own canvas.
//
// Above the rolls, the occasion chips from the style plan: All, Everyday,
// Holidays. Nothing is ever hidden by the seasons either — the Holiday roll
// is only reordered to the front in its season (November 1 to January 6), and
// inside it the season's occasion (Christmas and New Year from December 1,
// Thanksgiving from October 20) leads.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import { useStripCanvas } from "./useStripCanvas";
import { templatesByFamily } from "@/lib/templates";
import { filterByOccasion, orderFamilies, orderTemplates, type OccasionFilter } from "@/lib/templates/seasons";
import type { LayoutId, ShapeId, TemplateFile } from "@/types";

const CHIPS: Array<{ id: OccasionFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "everyday", label: "Everyday" },
  { id: "holidays", label: "Holidays" },
];

interface StyleRollsProps {
  layoutId: LayoutId;
  shapeId: ShapeId;
  selectedId: string;
  onSelect: (template: TemplateFile) => void;
  /** Name of the group for assistive tech. */
  label?: string;
}

export function StyleRolls({ layoutId, shapeId, selectedId, onSelect, label = "Style rolls" }: StyleRollsProps) {
  const [occasion, setOccasion] = useState<OccasionFilter>("all");
  const now = useMemo(() => new Date(), []);
  const groups = useMemo(() => {
    const byFamily = templatesByFamily();
    return orderFamilies(byFamily, now)
      .map((group) => ({
        ...group,
        templates: orderTemplates(filterByOccasion(group.templates, occasion), now),
      }))
      .filter((group) => group.templates.length > 0);
  }, [occasion, now]);
  // Bring the selected roll into view once, on first paint — WITHOUT moving the
  // page: only the roll's own row scrolls sideways and, on the tall scrollable
  // wall (iPad landscape), the wall itself scrolls. scrollIntoView would drag
  // the whole page down to the rolls on a phone or iPad portrait, landing the
  // person mid-flow instead of at the three steps.
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const btn = selectedRef.current;
    if (!btn) return;
    const row = btn.closest("ul");
    if (row && row.scrollWidth > row.clientWidth) {
      const left = btn.offsetLeft;
      if (left < row.scrollLeft || left + btn.offsetWidth > row.scrollLeft + row.clientWidth) {
        row.scrollLeft = Math.max(0, left - (row.clientWidth - btn.offsetWidth) / 2);
      }
    }
    const panel = btn.closest(".roll-panel");
    if (panel && panel.scrollHeight > panel.clientHeight) {
      const pb = panel.getBoundingClientRect();
      const bb = btn.getBoundingClientRect();
      if (bb.top < pb.top || bb.bottom > pb.bottom) {
        panel.scrollTop += bb.top - pb.top - 8;
      }
    }
  }, []);

  return (
    <section aria-label={label} className="roll-panel min-w-0">
      <div className="mb-3 flex gap-2" role="group" aria-label="Occasion filter">
        {CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            aria-pressed={occasion === chip.id}
            onClick={() => setOccasion(chip.id)}
            className="chip"
          >
            {chip.label}
          </button>
        ))}
      </div>
      <ul className="flex flex-col gap-4">
        {groups.map((group) => {
          const headingId = `rolls-${group.family.id}`;
          return (
            <li key={group.family.id}>
              <div className="mb-1 flex items-baseline gap-2">
                <h2 id={headingId} className="t-label">
                  {group.family.label}
                </h2>
                <span className="t-stamp text-blue">{group.family.blurb}</span>
              </div>
              <ul
                aria-labelledby={headingId}
                className="no-scrollbar flex gap-2 overflow-x-auto scroll-snap-x pb-6 pt-3"
              >
                {group.templates.map((template, index) => (
                  <StyleRoll
                    key={template.id}
                    template={template}
                    layoutId={layoutId}
                    shapeId={shapeId}
                    index={index}
                    selected={selectedId === template.id}
                    onSelect={onSelect}
                    anchor={selectedId === template.id ? selectedRef : undefined}
                  />
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface StyleRollProps {
  template: TemplateFile;
  layoutId: LayoutId;
  shapeId: ShapeId;
  index: number;
  selected: boolean;
  onSelect: (template: TemplateFile) => void;
  anchor?: Ref<HTMLButtonElement>;
}

function StyleRoll({ template, layoutId, shapeId, index, selected, onSelect, anchor }: StyleRollProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const strip = useStripCanvas({ template, layoutId, shapeId, canvasRef, boxRef });
  const name = template.name;
  return (
    <li className="scroll-snap-start flex-none">
      <button
        ref={anchor}
        type="button"
        className="roll"
        aria-pressed={selected}
        aria-label={`${template.isNew ? "New. " : ""}${name}`}
        title={name}
        onClick={() => onSelect(template)}
      >
        <div
          ref={boxRef}
          className={`roll-paper relative bg-paper transition-opacity duration-150 ${
            strip.drawn ? "opacity-100" : "opacity-0"
          }`}
          style={{ aspectRatio: strip.aspect }}
        >
          <canvas
            ref={canvasRef}
            aria-hidden
            className="absolute inset-0 h-full w-full object-contain"
          />
        </div>
        {template.isNew && (
          <span
            aria-hidden
            className="new-badge anim-slap"
            style={
              {
                "--slap-delay": `${(index % 5) * 60}ms`,
                "--slap-rotation": "8deg",
              } as CSSProperties
            }
          >
            New
          </span>
        )}
        {selected && (
          <span aria-hidden className="roll-tag">
            <span className="anim-slap inline-block" style={{ "--slap-rotation": "0deg" } as CSSProperties}>
              {name}
            </span>
          </span>
        )}
      </button>
    </li>
  );
}
