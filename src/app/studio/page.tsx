"use client";

// Studio (brief): "Paper desk. Centre: the strip with a real shadow on a
// deep-paper desk. Floating dark pill dock at the bottom with 6 tools. Right
// sheet (320 px) slides in for the active tool. Dock: Style, Photos,
// Stickers, Frills, Text, Layers. Selected tool = sun dot. Undo and redo as
// small chips top left. Done = yellow, top right."

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { StudioCanvas } from "@/components/studio/StudioCanvas";
import type { DragGeometry } from "@/lib/studio/dragSession";
import { LayersPanel } from "@/components/studio/LayersPanel";
import { PropertiesPanel } from "@/components/studio/PropertiesPanel";
import { BackgroundPanel } from "@/components/studio/BackgroundPanel";
import { ElementsPanel } from "@/components/studio/ElementsPanel";
import { TextPanel } from "@/components/studio/TextPanel";
import { UploadsPanel } from "@/components/studio/UploadsPanel";
import { TemplatesPanel } from "@/components/studio/TemplatesPanel";
import { PhotosPanel } from "@/components/studio/PhotosPanel";
import { newElementId } from "@/lib/editor/document";
import { useSessionStore, useRequiredCuts } from "@/store/session";
import { getTemplate } from "@/lib/templates";
import { unlockPrintAudio } from "@/lib/exporter/printSound";
import type {
  AnyElement,
  StickerElement,
  FrillElement,
  TextElement,
  ImageElement,
} from "@/types";
import {
  ArrowLeft,
  Images,
  Layers,
  Palette,
  Pencil,
  Redo2,
  Ribbon,
  Sticker,
  Type,
  Undo2,
  X,
} from "lucide-react";

type ToolId = "style" | "photos" | "stickers" | "frills" | "text" | "layers";

const TOOLS: Array<{ id: ToolId; label: string; icon: typeof Palette }> = [
  { id: "style", label: "Style", icon: Palette },
  { id: "photos", label: "Photos", icon: Images },
  { id: "stickers", label: "Stickers", icon: Sticker },
  { id: "frills", label: "Frills", icon: Ribbon },
  { id: "text", label: "Text", icon: Type },
  { id: "layers", label: "Layers", icon: Layers },
];

export default function StudioPage() {
  const router = useRouter();
  const cuts = useRequiredCuts();
  const templateId = useSessionStore((s) => s.templateId);
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const photos = useSessionStore((s) => s.photos);
  const shots = useSessionStore((s) => s.shots);
  const updatePhoto = useSessionStore((s) => s.updatePhoto);
  const overrides = useSessionStore((s) => s.elementOverrides);
  const setOverrides = useSessionStore((s) => s.setElementOverrides);
  const pushHistory = useSessionStore((s) => s.pushHistory);
  const undo = useSessionStore((s) => s.undo);
  const redo = useSessionStore((s) => s.redo);
  const projectName = useSessionStore((s) => s.projectName);
  const saveState = useSessionStore((s) => s.saveState);
  const past = useSessionStore((s) => s.past);
  const future = useSessionStore((s) => s.future);

  const template = getTemplate(templateId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  // The one-time hint that makes the strip's text look editable.
  const [showHint, setShowHint] = useState(true);

  // The hint leaves on its own after a few seconds; picking anything hides
  // it too (the render checks `!selectedId`).
  useEffect(() => {
    const t = setTimeout(() => setShowHint(false), 6000);
    return () => clearTimeout(t);
  }, []);

  // Merge template + overrides for the layers list and the canvas.
  const mergedElements = useMemo<AnyElement[]>(() => {
    const out: AnyElement[] = [];
    const seen = new Set<string>();
    for (const el of template.elements) {
      const ov = overrides.find((o) => o.id === el.id);
      if (ov) {
        out.push(ov);
        seen.add(ov.id);
      } else {
        out.push(el);
      }
    }
    for (const ov of overrides) {
      if (!seen.has(ov.id)) out.push(ov);
    }
    return out;
  }, [template, overrides]);

  const updateOverrides = useCallback(
    (next: AnyElement[]) => {
      pushHistory();
      setOverrides(next);
    },
    [pushHistory, setOverrides]
  );

  const addEl = (el: AnyElement) => {
    updateOverrides([...overrides, el]);
    setSelectedId(el.id);
    if (!activeTool) setActiveTool("layers");
  };

  const patchElement = (id: string, patch: Partial<AnyElement>) => {
    const existing = mergedElements.find((e) => e.id === id);
    if (!existing) return;
    const inOverrides = overrides.some((o) => o.id === id);
    if (inOverrides) {
      // Don't pushHistory for live drag (too many entries). Caller decides.
      setOverrides(overrides.map((o) => (o.id === id ? ({ ...o, ...patch } as AnyElement) : o)));
    } else {
      setOverrides([...overrides, { ...existing, ...patch } as AnyElement]);
    }
  };

  // A move, resize or rotation that finished on the strip: one gesture, one
  // undo step. Moving or scaling a sticker by hand clears its corner anchor:
  // it becomes a free element again, where and as large as it was let go.
  const commitTransform = (id: string, geometry: DragGeometry) => {
    if (!mergedElements.some((e) => e.id === id)) return;
    pushHistory();
    patchElement(id, { ...geometry, anchor: undefined } as any);
  };

  const onToggleVisible = (id: string) => {
    const el = mergedElements.find((e) => e.id === id);
    if (!el) return;
    pushHistory();
    patchElement(id, { visible: !(el.visible ?? true) });
  };
  const onToggleLocked = (id: string) => {
    const el = mergedElements.find((e) => e.id === id);
    if (!el) return;
    pushHistory();
    patchElement(id, { locked: !(el.locked ?? false) });
  };
  const onDuplicate = (id: string) => {
    const el = mergedElements.find((e) => e.id === id);
    if (!el) return;
    const copy = { ...el, id: newElementId(el.type), x: (el.x ?? 0) + 24, y: (el.y ?? 0) + 24 } as AnyElement;
    updateOverrides([...overrides, copy]);
    setSelectedId(copy.id);
  };
  const onDelete = (id: string) => {
    const isTemplateEl = template.elements.some((e) => e.id === id);
    pushHistory();
    if (isTemplateEl) {
      patchElement(id, { visible: false });
    } else {
      setOverrides(overrides.filter((o) => o.id !== id));
    }
    setSelectedId(null);
  };
  const onReorder = (id: string, dir: -1 | 1) => {
    const idx = overrides.findIndex((o) => o.id === id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= overrides.length) return;
    pushHistory();
    const next = [...overrides];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setOverrides(next);
  };

  const onBackgroundChange = (bg: typeof template.background) => {
    pushHistory();
    const bgEl: AnyElement = {
      id: "__background__",
      type: "background",
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      ...({ base: bg.base, overlays: bg.overlays } as any),
    } as AnyElement;
    const filtered = overrides.filter((o) => o.id !== "__background__");
    setOverrides([...filtered, bgEl]);
  };

  // Compute the EFFECTIVE background: template defaults overridden by any
  // __background__ override the user created via the Background panel.
  const bgOverrideEl = overrides.find((o) => o.id === "__background__") as any;
  const effectiveBg: typeof template.background = bgOverrideEl
    ? { base: bgOverrideEl.base, overlays: bgOverrideEl.overlays }
    : template.background;

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        const t = e.target as HTMLElement;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        e.preventDefault();
        onDelete(selectedId);
      } else if (e.key === "Escape") {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, overrides, template]);

  const selectedEl = selectedId ? mergedElements.find((e) => e.id === selectedId) ?? null : null;

  // Editing text on the strip: the sheet opens with a plain editor. History
  // is pushed once per editing session, not on every keystroke.
  const textEditOpen = !activeTool && selectedEl?.type === "text";
  const textHistoryRef = useRef<string | null>(null);
  const patchTextLive = (patch: Partial<AnyElement>) => {
    if (!selectedId) return;
    if (textHistoryRef.current !== selectedId) {
      pushHistory();
      textHistoryRef.current = selectedId;
    }
    patchElement(selectedId, patch);
  };

  // When patching the selected element from the properties panel, push
  // history once per change.
  const patchSelectedWithHistory = (patch: Partial<AnyElement>) => {
    if (!selectedId) return;
    pushHistory();
    patchElement(selectedId, patch);
  };

  const sheetOpen = activeTool !== null || textEditOpen;
  const openToolLabel = textEditOpen ? "Edit text" : activeTool ? TOOLS.find((t) => t.id === activeTool)!.label : "Tools";

  // On a phone the tool sheet is a bottom sheet: the strip keeps the room
  // above it. Its height feeds the desk through --sheet-h, and the keyboard
  // (which shrinks the visible viewport on iOS) through --kb.
  const mainRef = useRef<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const sheet = sheetRef.current;
    const main = mainRef.current;
    if (!sheet || !main || typeof ResizeObserver === "undefined") return;
    const update = () => main.style.setProperty("--sheet-h", `${Math.round(sheet.getBoundingClientRect().height)}px`);
    const observer = new ResizeObserver(update);
    observer.observe(sheet);
    update();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const vv = window.visualViewport;
    const main = mainRef.current;
    if (!vv || !main) return;
    const update = () =>
      main.style.setProperty("--kb", `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // The sheet's handle: drag it down (or tap it) to put the sheet away.
  const grabRef = useRef<number | null>(null);
  const closeSheet = () => (textEditOpen ? setSelectedId(null) : setActiveTool(null));
  const onGrabDown = (e: React.PointerEvent<HTMLDivElement>) => {
    grabRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    sheetRef.current?.setAttribute("data-grabbing", "true");
  };
  const onGrabMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (grabRef.current === null || !sheetRef.current) return;
    sheetRef.current.style.setProperty("--grab", `${Math.max(0, e.clientY - grabRef.current)}px`);
  };
  const onGrabUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = grabRef.current;
    grabRef.current = null;
    const sheet = sheetRef.current;
    if (!sheet) return;
    const dy = start === null ? 0 : e.clientY - start;
    sheet.style.removeProperty("--grab");
    sheet.removeAttribute("data-grabbing");
    // Dragged down far enough, or tapped: the sheet goes away. A short drag
    // only springs back.
    if (dy >= 48 || Math.abs(dy) < 6) closeSheet();
  };

  return (
    <main
      ref={mainRef}
      className="screen screen-fixed studio paper-grain overflow-hidden bg-paper-deep"
      data-sheet-open={sheetOpen}
    >
      {/* Top chips: back, undo, redo — and the yellow Done at the right. */}
      <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-4 pt-4 md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <IconButton icon={ArrowLeft} label="Back to picking shots" onClick={() => router.push("/pick")} />
          <button type="button" className="chip" aria-label="Undo" onClick={undo} disabled={past.length === 0}>
            <Undo2 size={14} aria-hidden />
          </button>
          <button type="button" className="chip" aria-label="Redo" onClick={redo} disabled={future.length === 0}>
            <Redo2 size={14} aria-hidden />
          </button>
          <span className="t-label hidden truncate text-ink-soft md:inline">{projectName}</span>
        </div>
        <div className="flex items-center gap-2">
          {saveState !== "idle" && (
            <span className="t-stamp hidden text-ink-soft min-[420px]:inline">
              {saveState === "saving"
                ? "Saving…"
                : saveState === "saved"
                  ? "Saved"
                  : saveState === "skipped"
                    ? "Not kept · wall off"
                    : "Save failed"}
            </span>
          )}
          <Button
            onClick={() => {
              // Unlock the print machine's sounds while this tap can (Safari
              // only starts audio inside a gesture; Export opens without one).
              unlockPrintAudio();
              router.push("/export");
            }}
          >
            Done
          </Button>
        </div>
      </header>

      {/* The desk: the strip centred on deep paper, with a real shadow. On a
          phone the strip fits the room left above the tool sheet. */}
      <div className="studio-desk">
        <StudioCanvas
          template={template}
          layoutId={layoutId}
          shapeId={shapeId}
          photos={photos}
          elements={mergedElements}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onTransform={commitTransform}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
          onSwapPhotos={(a, b) => useSessionStore.getState().swapPhotos(a, b)}
        />
      </div>

      {/* Tool sheet: slides in from the right for the active tool, or up
          from the bottom on a phone. Tapping the strip never closes it. */}
      <aside
        ref={sheetRef}
        className="tool-sheet"
        data-open={sheetOpen}
        aria-label={`${openToolLabel} panel`}
        inert={!sheetOpen}
      >
        <div
          className="sheet-grab"
          aria-hidden
          onPointerDown={onGrabDown}
          onPointerMove={onGrabMove}
          onPointerUp={onGrabUp}
          onPointerCancel={onGrabUp}
        >
          <span className="sheet-grab-bar" />
        </div>
        <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
          <p className="t-label">{openToolLabel}</p>
          <IconButton icon={X} label="Close panel" onClick={closeSheet} />
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {textEditOpen && selectedEl?.type === "text" && (
            <TextEditPanel element={selectedEl} onPatch={patchTextLive} />
          )}
          {activeTool === "style" && (
            <>
              <TemplatesPanel />
              <div className="my-4 border-t border-ink/10" />
              <BackgroundPanel background={effectiveBg} onChange={onBackgroundChange} />
            </>
          )}
          {activeTool === "photos" && (
            <PhotosPanel
              cuts={cuts}
              photos={photos}
              shots={shots}
              shapeId={shapeId}
              onUpdatePhoto={(index, photo) => {
                pushHistory();
                updatePhoto(index, photo);
              }}
            />
          )}
          {activeTool === "stickers" && (
            <ElementsPanel kind="stickers" onAddSticker={(el: StickerElement) => addEl(el)} onAddFrill={() => {}} />
          )}
          {activeTool === "frills" && (
            <>
              <ElementsPanel kind="frills" onAddSticker={() => {}} onAddFrill={(el: FrillElement) => addEl(el)} />
              <div className="my-4 border-t border-ink/10" />
              <UploadsPanel onAddImage={(el: ImageElement) => addEl(el)} />
            </>
          )}
          {activeTool === "text" && <TextPanel onAddText={(el: TextElement) => addEl(el)} />}
          {activeTool === "layers" && (
            <LayersPanel
              elements={mergedElements}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onToggleVisible={onToggleVisible}
              onToggleLocked={onToggleLocked}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
              onReorder={onReorder}
            />
          )}
          {selectedEl && activeTool !== "layers" && (
            <>
              <div className="my-4 border-t border-ink/10" />
              <PropertiesPanel element={selectedEl} onUpdate={(patch) => patchSelectedWithHistory(patch as any)} />
            </>
          )}
        </div>
      </aside>

      {/* A nudge: the strip's own text is editable. */}
      {showHint && !selectedId && !sheetOpen && (
        <button
          type="button"
          className="chip absolute bottom-28 left-1/2 z-30 -translate-x-1/2"
          onClick={() => setShowHint(false)}
        >
          <Pencil size={14} aria-hidden /> Tap any text on the strip to edit it
        </button>
      )}

      {/* The dock: six tools, sun dot on the selected one. */}
      <nav className="dock" aria-label="Studio tools">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              className="dock-btn"
              aria-pressed={active}
              aria-label={tool.label}
              onClick={() => setActiveTool(active ? null : tool.id)}
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden />
              <span className="hidden min-[420px]:inline">{tool.label}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );
}

// Inline editor for a text element picked straight off the strip. Changes
// apply as you type; the date token expands at render time.
function TextEditPanel({
  element,
  onPatch,
}: {
  element: TextElement;
  onPatch: (patch: Partial<AnyElement>) => void;
}) {
  const [draft, setDraft] = useState(element.text ?? "");
  // Adjust state during render (React's sanctioned pattern): when the picked
  // element changes, or undo rewrites its text, the draft follows.
  const [seenId, setSeenId] = useState(element.id);
  const [seenText, setSeenText] = useState(element.text ?? "");
  if (element.id !== seenId || (element.text ?? "") !== seenText) {
    setSeenId(element.id);
    setSeenText(element.text ?? "");
    setDraft(element.text ?? "");
  }
  return (
    <div>
      <p className="t-label mb-2">Text on the strip</p>
      <textarea
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          onPatch({ text: e.target.value } as Partial<AnyElement>);
        }}
        rows={3}
        className="w-full rounded-md border border-black/10 bg-cream px-3 py-2 text-sm"
        aria-label="Text on the strip"
      />
      <p className="t-stamp mt-2 text-ink-soft">
        Type <code className="bg-milk px-1 rounded">{"{{date}}"}</code> for today&apos;s date (mm.dd.yy)
      </p>
    </div>
  );
}
