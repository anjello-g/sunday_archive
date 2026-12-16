"use client";

// Draft persistence (plan #3): the booth's shots, selection and strip choice
// are kept in IndexedDB, so a reload or a stray swipe does not lose a visit.
// Home offers "Continue your last strip"; starting a new visit clears the draft.

import { useEffect } from "react";
import { idbDelete, idbGet, idbPut } from "@/lib/storage/idb";
import { blobToImage } from "@/lib/capture/useCamera";
import { useSessionStore } from "@/store/session";
import type { LayoutId, ShapeId } from "@/types";

const DRAFT_KEY = "draft";

interface DraftShot {
  blob: Blob;
  width: number;
  height: number;
}

export interface Draft {
  key: typeof DRAFT_KEY;
  shots: DraftShot[];
  selection: number[];
  shootCount: number;
  favourites: number[];
  templateId: string;
  layoutId: LayoutId;
  shapeId: ShapeId;
  updatedAt: number;
}

/** Write the current booth to the draft, or clear it when there are no shots. */
export async function saveDraft(): Promise<void> {
  const s = useSessionStore.getState();
  const shots: DraftShot[] = s.shots.flatMap((p) =>
    p.blob ? [{ blob: p.blob, width: p.width, height: p.height }] : []
  );
  if (shots.length === 0) {
    await clearDraft();
    return;
  }
  const draft: Draft = {
    key: DRAFT_KEY,
    shots,
    selection: s.selection,
    shootCount: s.shootCount,
    favourites: s.favourites,
    templateId: s.templateId,
    layoutId: s.layoutId,
    shapeId: s.shapeId,
    updatedAt: Date.now(),
  };
  try {
    await idbPut("meta", draft);
  } catch (err) {
    console.error("[draft] Could not save:", err);
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await idbDelete("meta", DRAFT_KEY);
  } catch {
    // No draft yet, or storage refused; nothing to do.
  }
}

export async function loadDraft(): Promise<Draft | null> {
  try {
    const draft = await idbGet<Draft>("meta", DRAFT_KEY);
    return draft && draft.shots.length > 0 ? draft : null;
  } catch {
    return null;
  }
}

/** Put a draft back into the session, decoding each blob into an image. */
export async function restoreDraft(draft: Draft): Promise<void> {
  const photos = await Promise.all(
    draft.shots.map(async (s) => {
      const img = await blobToImage(s.blob);
      return { img, width: s.width, height: s.height, blob: s.blob };
    })
  );
  useSessionStore.setState({
    templateId: draft.templateId,
    layoutId: draft.layoutId,
    shapeId: draft.shapeId,
    shots: photos,
    selection: draft.selection,
    shootCount: draft.shootCount,
    favourites: draft.favourites,
    photos: [],
    elementOverrides: [],
    retakeSlot: null,
    retakeFrom: null,
    projectId: null,
    projectName: "Untitled strip",
  });
}

/** Save the booth 900 ms after it changes; no writes on unchanged renders.
 *  Mounting with shots already in the reel (e.g. Pick after a capture) saves
 *  once, and a pending save is flushed if the screen unmounts. */
export function useDraftAutosave(): void {
  useEffect(() => {
    let timer: number | null = null;
    if (useSessionStore.getState().shots.length > 0) void saveDraft();
    const unsubscribe = useSessionStore.subscribe((state, prev) => {
      if (
        state.shots === prev.shots &&
        state.selection === prev.selection &&
        state.shootCount === prev.shootCount &&
        state.favourites === prev.favourites
      ) {
        return;
      }
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void saveDraft();
      }, 900);
    });
    return () => {
      unsubscribe();
      if (timer !== null) {
        window.clearTimeout(timer);
        void saveDraft();
      }
    };
  }, []);
}
