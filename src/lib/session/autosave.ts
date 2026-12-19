"use client";

// Autosave: a strip is kept when it reaches the share screen. This is the
// only producer of the Projects wall. Saving again over an open strip updates
// it in place (same id, same creation date) instead of adding a copy.

import { useEffect } from "react";
import { useSessionStore, type SaveState } from "@/store/session";
import { getCutsForLayout, getCanvasForLayout } from "@/lib/layouts";
import { getTemplate } from "@/lib/templates";
import { footerEditsForSave, footerSettingsFromPrefs } from "@/lib/templates/footerText";
import { renderToOffscreen, awaitFonts, resolveStripElements, type PhotoSource } from "@/lib/rendering/renderer";
import { saveProject, type SavedProject } from "@/lib/storage/projects";
import { getPref } from "@/lib/storage/prefs";
import { clearDraft } from "@/lib/session/draft";
import type { AnyElement, LayoutId, ShapeId } from "@/types";

// Wall thumbnails are small on purpose: they sit in IndexedDB with the project.
const THUMB_WIDTH = 96;

// True while a save is writing.
let saving = false;

async function photoBlob(photo: PhotoSource): Promise<Blob | null> {
  if (photo.blob) return photo.blob;
  if (!photo.img) return null;
  const canvas = document.createElement("canvas");
  canvas.width = photo.width;
  canvas.height = photo.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(photo.img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92));
}

async function makeThumb(
  templateId: string,
  layoutId: LayoutId,
  shapeId: ShapeId,
  overrides: AnyElement[],
  photos: PhotoSource[]
): Promise<string | undefined> {
  try {
    const template = getTemplate(templateId);
    const canvas = getCanvasForLayout(layoutId, shapeId);
    // The resolved set, so a frozen caption's characters load in the face
    // that will draw them (fix plan item 3).
    await awaitFonts(resolveStripElements(template, overrides));
    const off = renderToOffscreen(
      { template, layoutId, shapeId, photos, elementsOverride: overrides },
      THUMB_WIDTH / canvas.w
    );
    return off.toDataURL("image/jpeg", 0.8);
  } catch (err) {
    console.error("[autosave] Thumbnail failed:", err);
    return undefined;
  }
}

/**
 * Writes the working session to the Projects wall and remembers the strip's
 * id in the session. Returns the saved strip, or null when there is nothing to
 * keep (no photos yet) or storage refused.
 */
export async function saveSessionProject(): Promise<SavedProject | null> {
  const session = useSessionStore.getState();
  // One save at a time: a second call while the first is writing would add a
  // copy instead of updating the strip.
  if (saving) return null;
  // The Strip Wall is off: nothing new is kept. A strip reopened from the
  // wall still updates in place (same id, no new storage), so the wall never
  // goes stale while it is off. The draft is cleared either way — no shots
  // linger behind an unkept strip.
  if (!getPref("stripWallEnabled", true) && !session.projectId) {
    session.setSaveState("skipped");
    void clearDraft();
    return null;
  }
  const cuts = getCutsForLayout(session.layoutId);
  const photos = session.photos.slice(0, cuts);
  if (photos.length === 0 || photos.every((p) => !p.img && !p.blob)) return null;

  saving = true;
  session.setSaveState("saving");
  try {
    const template = getTemplate(session.templateId);
    // Freeze the strip-text choice (fix plan item 3): the caption (and the
    // date visibility) is written into the saved overrides as ordinary
    // edits, so a strip on the wall keeps the words it was made with even
    // after the setting changes. Lines the person edited in Studio are
    // already permanent and are not frozen.
    const frozen = footerEditsForSave(template, session.elementOverrides, footerSettingsFromPrefs());
    const savedOverrides = [...session.elementOverrides, ...frozen];
    const blobs = await Promise.all(photos.map(photoBlob));
    const kept = blobs.flatMap((blob, slotIndex) => (blob ? [{ blob, slotIndex }] : []));
    if (kept.length === 0) {
      session.setSaveState("idle");
      return null;
    }
    const thumb = await makeThumb(
      session.templateId,
      session.layoutId,
      session.shapeId,
      savedOverrides,
      photos
    );
    const saved = await saveProject({
      id: session.projectId ?? undefined,
      name: session.projectName.trim() || "Untitled strip",
      templateId: session.templateId,
      layoutId: session.layoutId,
      shapeId: session.shapeId,
      elementOverrides: savedOverrides,
      photos: kept,
      thumb,
    });
    // The session may have been reset while storage was busy (Home, then Start):
    // a new session must not inherit the id of the strip just saved.
    const now = useSessionStore.getState();
    if (now.photos === session.photos && now.projectId === session.projectId) {
      now.setProject(saved.id, saved.name);
      now.setSaveState("saved");
    }
    // The strip is on the wall now: the booth draft has done its job.
    void clearDraft();
    return saved;
  } catch (err) {
    console.error("[autosave] Could not save the strip:", err);
    useSessionStore.getState().setSaveState("failed");
    return null;
  } finally {
    saving = false;
  }
}

/** Saves the session once when a screen mounts, and reports how it went. */
export function useAutosaveOnMount(): SaveState {
  const saveState = useSessionStore((s) => s.saveState);
  useEffect(() => {
    void saveSessionProject();
  }, []);
  return saveState;
}
