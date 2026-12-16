// Sunday Archive — editor document model + history helpers.
// Layers are typed elements with stable IDs. History is a capped stack of
// element arrays (the Phase 4 spec calls for patch/command history capped at 100).

import type { AnyElement, PhotoSlotElement } from "@/types";

export interface DocumentModel {
  elements: AnyElement[];
  selectedId: string | null;
}

export function createDocument(overrides: AnyElement[]): DocumentModel {
  return { elements: overrides, selectedId: null };
}

export function selectElement(doc: DocumentModel, id: string | null): DocumentModel {
  return { ...doc, selectedId: id };
}

export function updateElement(doc: DocumentModel, id: string, patch: Partial<AnyElement>): DocumentModel {
  return {
    ...doc,
    elements: doc.elements.map((el) => (el.id === id ? ({ ...el, ...patch } as AnyElement) : el)),
  };
}

export function addElement(doc: DocumentModel, el: AnyElement): DocumentModel {
  return { ...doc, elements: [...doc.elements, el], selectedId: el.id };
}

export function removeElement(doc: DocumentModel, id: string): DocumentModel {
  return {
    ...doc,
    elements: doc.elements.filter((el) => el.id !== id),
    selectedId: doc.selectedId === id ? null : doc.selectedId,
  };
}

export function duplicateElement(doc: DocumentModel, id: string): DocumentModel {
  const el = doc.elements.find((e) => e.id === id);
  if (!el) return doc;
  const newId = `${el.id}-copy-${Date.now().toString(36)}`;
  const copy = { ...el, id: newId, x: (el.x ?? 0) + 20, y: (el.y ?? 0) + 20 } as AnyElement;
  return { ...doc, elements: [...doc.elements, copy], selectedId: newId };
}

export function reorderElement(doc: DocumentModel, id: string, direction: -1 | 1): DocumentModel {
  const idx = doc.elements.findIndex((el) => el.id === id);
  if (idx < 0) return doc;
  const target = idx + direction;
  if (target < 0 || target >= doc.elements.length) return doc;
  const next = [...doc.elements];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  return { ...doc, elements: next };
}

export function toggleVisible(doc: DocumentModel, id: string): DocumentModel {
  return updateElement(doc, id, { visible: !doc.elements.find((e) => e.id === id)?.visible });
}

export function toggleLocked(doc: DocumentModel, id: string): DocumentModel {
  return updateElement(doc, id, { locked: !doc.elements.find((e) => e.id === id)?.locked });
}

export function renameElement(doc: DocumentModel, id: string, name: string): DocumentModel {
  const el = doc.elements.find((e) => e.id === id);
  if (!el) return doc;
  if (el.type === "text") return updateElement(doc, id, { text: name } as Partial<AnyElement>);
  return updateElement(doc, id, { id } as Partial<AnyElement>);
}

export function getPhotoSlotOverrides(doc: DocumentModel): PhotoSlotElement[] {
  return doc.elements.filter((el): el is PhotoSlotElement => el.type === "photo-slot");
}

// Find an element by id (typed).
export function getElement<T extends AnyElement>(doc: DocumentModel, id: string, kind: T["type"]): T | null {
  const el = doc.elements.find((e) => e.id === id && e.type === kind);
  return (el as T) ?? null;
}

// History is implemented as a pair of stacks. Each entry is a deep-ish
// snapshot of the elements array (one level deep — sufficient for our use).
export interface History {
  past: AnyElement[][];
  future: AnyElement[][];
}

export function pushHistory(history: History, current: AnyElement[]): History {
  const past = [...history.past, current.map((el) => ({ ...el }))];
  if (past.length > 100) past.shift();
  return { past, future: [] };
}

export function undo(history: History, current: AnyElement[]): { history: History; next: AnyElement[] | null } {
  if (history.past.length === 0) return { history, next: null };
  const past = [...history.past];
  const last = past.pop()!;
  const future = [current.map((el) => ({ ...el })), ...history.future];
  return { history: { past, future }, next: last };
}

export function redo(history: History, current: AnyElement[]): { history: History; next: AnyElement[] | null } {
  if (history.future.length === 0) return { history, next: null };
  const future = [...history.future];
  const next = future.shift()!;
  const past = [...history.past, current.map((el) => ({ ...el }))];
  return { history: { past, future }, next };
}

// Generate a stable id for new elements.
export function newElementId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}
