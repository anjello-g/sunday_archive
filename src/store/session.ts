// Sunday Archive — global session store (Zustand).
// Holds the working session: layout, shape, template, captured photos,
// editor document, autosave status. Persists small prefs to localStorage.

import { create } from "zustand";
import type { LayoutId, ShapeId, AnyElement } from "@/types";
import { getTemplate, TEMPLATES } from "@/lib/templates";
import { DEFAULT_LAYOUT_FOR_CUTS, getSlots, getCutsForLayout } from "@/lib/layouts";
import type { PhotoSource } from "@/lib/rendering/renderer";

// "skipped": the Strip Wall is off, so the strip is kept nowhere (a strip
// reopened from the wall still updates in place — see autosave.ts).
export type SaveState = "idle" | "saving" | "saved" | "skipped" | "failed";

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  templateId: string;
  layoutId: LayoutId;
  shapeId: ShapeId;
}

interface SessionState {
  // Selection
  templateId: string;
  layoutId: LayoutId;
  shapeId: ShapeId;

  // Photos captured in this session (Blobs + decoded HTMLImageElements).
  // Stored as object URLs so they survive re-renders without re-decoding.
  photos: PhotoSource[];

  // The booth: every shot taken in Capture, in order, and which shots are
  // placed in the strip's slots on Pick (shot index per slot, -1 empty).
  shots: PhotoSource[];
  selection: number[];
  shootCount: number;
  // Retake any slot: the shot index being replaced, and where the retake was
  // asked for (the booth keeps you in the booth; Pick brings you back to Pick).
  retakeSlot: number | null;
  retakeFrom: "capture" | "pick" | null;
  // Favourite shot indices, used by Pick's star and auto-pick.
  favourites: number[];

  // Editor document overrides. The renderer merges these with the template
  // so we never mutate the template itself.
  elementOverrides: AnyElement[];

  // Project identity (set when the user saves or reopens).
  projectId: string | null;
  projectName: string;
  saveState: SaveState;

  // History stack (Phase 4 undo/redo). Each entry is a snapshot of
  // elementOverrides at a point in time.
  past: AnyElement[][];
  future: AnyElement[][];

  // Actions
  setTemplate: (id: string) => void;
  setLayout: (id: LayoutId) => void;
  setShape: (id: ShapeId) => void;
  setShootPlan: (n: number) => void;
  setPhotos: (photos: PhotoSource[]) => void;
  updatePhoto: (index: number, photo: PhotoSource) => void;
  swapPhotos: (a: number, b: number) => void;
  pushShot: (photo: PhotoSource) => void;
  popShot: () => void;
  setShootCount: (n: number) => void;
  setSelection: (next: number[]) => void;
  setRetakeSlot: (slot: number | null, from?: "capture" | "pick" | null) => void;
  replaceShot: (index: number, photo: PhotoSource) => void;
  toggleFavourite: (index: number) => void;
  setElementOverrides: (next: AnyElement[]) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  resetSession: () => void;
  setProject: (id: string, name: string) => void;
  setSaveState: (s: SaveState) => void;
}

function defaultTemplateId() {
  return "plain-cream";
}

// Captured shots are object URLs; revoke them when a photo leaves the session
// so a long visit does not pin memory.
function revokePhotoUrl(photo: PhotoSource): void {
  const src = photo.img?.src;
  if (src && src.startsWith("blob:")) URL.revokeObjectURL(src);
}

const initialTemplate = getTemplate(defaultTemplateId());

export const useSessionStore = create<SessionState>((set, get) => ({
  templateId: initialTemplate.id,
  layoutId: initialTemplate.layout.id,
  shapeId: initialTemplate.layout.shape,
  photos: [],
  shots: [],
  selection: [],
  shootCount: 4,
  retakeSlot: null,
  retakeFrom: null,
  favourites: [],
  elementOverrides: [],
  projectId: null,
  projectName: "Untitled strip",
  saveState: "idle",
  past: [],
  future: [],

  setTemplate: (id) => {
    const t = getTemplate(id);
    // PRESERVE the user's current layout and shape. The template's
    // layout.id / layout.shape are just defaults for a fresh session — once
    // the user picked a layout or a shape, selecting a different template
    // must NOT snap either back. The renderer adapts the template's
    // text/sticker positions to whatever layout and shape are active.
    set({
      templateId: t.id,
      elementOverrides: [],
      past: [],
      future: [],
    });
  },
  setLayout: (id) => {
    // DON'T truncate photos — keep them all in state so switching back to a
    // larger layout restores them. The renderer only uses photos[0..cuts-1].
    // The shape is an independent choice and is kept.
    set({ layoutId: id, elementOverrides: [], past: [], future: [] });
  },
  setShape: (id) => set({ shapeId: id, elementOverrides: [], past: [], future: [] }),
  // The booth's shot pills are the real layout: choosing "N shots" means the
  // strip has N cuts (in the default arrangement for that count — a layout
  // that already has N cuts, like 2x2 for 4, keeps its own arrangement).
  setShootPlan: (n) => {
    const s = get();
    const target = DEFAULT_LAYOUT_FOR_CUTS[n];
    const keepLayout = target && getCutsForLayout(s.layoutId) === n;
    set({
      shootCount: n,
      layoutId: keepLayout ? s.layoutId : target ?? s.layoutId,
      elementOverrides: [],
      past: [],
      future: [],
    });
  },
  setPhotos: (photos) => set({ photos }),
  updatePhoto: (index, photo) => {
    const next = [...get().photos];
    next[index] = photo;
    set({ photos: next });
  },
  swapPhotos: (a, b) =>
    set((s) => {
      if (a === b || a < 0 || b < 0 || a >= s.photos.length || b >= s.photos.length) return s;
      const photos = [...s.photos];
      const tmp = photos[a]!;
      photos[a] = photos[b]!;
      photos[b] = tmp;
      return { photos };
    }),
  pushShot: (photo) => set({ shots: [...get().shots, photo] }),
  popShot: () => {
    const last = get().shots[get().shots.length - 1];
    if (last) revokePhotoUrl(last);
    set({ shots: get().shots.slice(0, -1) });
  },
  setShootCount: (n) => set({ shootCount: n }),
  setSelection: (next) => set({ selection: next }),
  setRetakeSlot: (slot, from = null) => set({ retakeSlot: slot, retakeFrom: slot === null ? null : from }),
  replaceShot: (index, photo) => {
    const shots = [...get().shots];
    if (index < 0 || index >= shots.length) {
      shots.push(photo);
    } else {
      revokePhotoUrl(shots[index]);
      shots[index] = photo;
    }
    set({ shots });
  },
  toggleFavourite: (index) =>
    set((s) => ({
      favourites: s.favourites.includes(index)
        ? s.favourites.filter((i) => i !== index)
        : [...s.favourites, index],
    })),
  setElementOverrides: (next) => set({ elementOverrides: next }),
  pushHistory: () => {
    const past = [...get().past, get().elementOverrides.map((el) => ({ ...el }))];
    if (past.length > 100) past.shift();
    set({ past: past as AnyElement[][], future: [] });
  },
  undo: () => {
    const past = [...get().past];
    if (past.length === 0) return;
    const last = past.pop()!;
    const future = [get().elementOverrides.map((el) => ({ ...el })), ...get().future];
    set({ past, future, elementOverrides: last });
  },
  redo: () => {
    const future = [...get().future];
    if (future.length === 0) return;
    const next = future.shift()!;
    const past = [...get().past, get().elementOverrides.map((el) => ({ ...el }))];
    set({ past, future, elementOverrides: next });
  },
  resetSession: () => {
    get().shots.forEach(revokePhotoUrl);
    get().photos.forEach(revokePhotoUrl);
    set({
      templateId: defaultTemplateId(),
      layoutId: initialTemplate.layout.id,
      shapeId: initialTemplate.layout.shape,
      photos: [],
      shots: [],
      selection: [],
      shootCount: 4,
      retakeSlot: null,
      retakeFrom: null,
      favourites: [],
      elementOverrides: [],
      projectId: null,
      projectName: "Untitled strip",
      saveState: "idle",
      past: [],
      future: [],
    });
  },
  setProject: (id, name) => set({ projectId: id, projectName: name }),
  setSaveState: (s) => set({ saveState: s }),
}));

// Convenience selector: how many cuts does the current layout require?
export function useRequiredCuts(): number {
  return useSessionStore((s) => getCutsForLayout(s.layoutId));
}

// Convenience selector: slot coordinates for the current selection.
export function useCurrentSlots() {
  return useSessionStore((s) => getSlots(s.layoutId, s.shapeId));
}

export { TEMPLATES };

// In development, expose the store's getState/setState on window so the
// preview can be driven from the dev console (e.g. to inject test photos).
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__sundayStore = useSessionStore;
}
