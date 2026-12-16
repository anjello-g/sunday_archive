"use client";

import { TEMPLATES } from "@/lib/templates";
import { TemplatePreview } from "@/components/select/TemplatePreview";
import { useSessionStore } from "@/store/session";
import type { LayoutId, ShapeId } from "@/types";

// Switching template in the studio applies the template's defaults but keeps
// the photos (which are tied to slot indices, not template ids).
export function TemplatesPanel() {
  const templateId = useSessionStore((s) => s.templateId);
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const setTemplate = useSessionStore((s) => s.setTemplate);
  return (
    <div>
      <p className="text-xs text-ink-soft mb-2 px-1">Switch style — photos stay.</p>
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))" }}>
        {TEMPLATES.map((t) => (
          <TemplatePreview
            key={t.id}
            template={t}
            layoutId={layoutId as LayoutId}
            shapeId={shapeId as ShapeId}
            selected={templateId === t.id}
            onSelect={() => setTemplate(t.id)}
          />
        ))}
      </div>
    </div>
  );
}
