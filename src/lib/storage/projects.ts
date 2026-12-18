// Sunday Archive — projects store. Saves the working session to IndexedDB.
// Photos are stored as Blobs in a separate store, referenced by id.

import { idbPut, idbGet, idbAll, idbEach, idbDelete, idbClear, STORES } from "./idb";
import type { LayoutId, ShapeId, AnyElement } from "@/types";

export interface SavedProject {
  id: string;
  name: string;
  templateId: string;
  layoutId: LayoutId;
  shapeId: ShapeId;
  elementOverrides: AnyElement[];
  photoIds: string[];
  // In slot order, as the photoIds above: index i of photoIds is cut i + 1.
  slotIndexes: number[];
  // Small JPEG of the finished strip (data URL), for the Projects wall.
  // Strips saved before this field exist render their thumbnail live instead.
  thumb?: string;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
}

export interface SavedPhoto {
  id: string;
  blob: Blob;
  projectId: string;
  slotIndex: number;
  createdAt: number;
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export async function saveProject(input: {
  id?: string;
  name: string;
  templateId: string;
  layoutId: LayoutId;
  shapeId: ShapeId;
  elementOverrides: AnyElement[];
  photos: { blob: Blob; slotIndex: number }[];
  thumb?: string;
}): Promise<SavedProject> {
  const now = Date.now();
  // Saving over an existing strip replaces its photos, so the old ones must go.
  const previous = input.id ? await getProject(input.id) : undefined;
  const id = previous?.id ?? input.id ?? uid("proj");
  if (previous) {
    await Promise.all(previous.photoIds.map((pid) => idbDelete(STORES.photos.name, pid)));
  }
  // Persist each photo blob individually, keeping the slot order.
  const photoIds: string[] = [];
  const slotIndexes: number[] = [];
  for (const p of input.photos) {
    const photoId = uid("photo");
    await idbPut<SavedPhoto>(STORES.photos.name, {
      id: photoId,
      blob: p.blob,
      projectId: id,
      slotIndex: p.slotIndex,
      createdAt: now,
    });
    photoIds.push(photoId);
    slotIndexes.push(p.slotIndex);
  }
  const project: SavedProject = {
    id,
    name: input.name,
    templateId: input.templateId,
    layoutId: input.layoutId,
    shapeId: input.shapeId,
    elementOverrides: input.elementOverrides,
    photoIds,
    slotIndexes,
    thumb: input.thumb ?? previous?.thumb,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    schemaVersion: 1,
  };
  await idbPut<SavedProject>(STORES.projects.name, project);
  return project;
}

export async function getProject(id: string): Promise<SavedProject | undefined> {
  return idbGet<SavedProject>(STORES.projects.name, id);
}

export async function listProjects(): Promise<SavedProject[]> {
  const all = await idbAll<SavedProject>(STORES.projects.name);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProject(id: string): Promise<void> {
  const project = await getProject(id);
  if (project) {
    await Promise.all(project.photoIds.map((pid) => idbDelete(STORES.photos.name, pid)));
  }
  await idbDelete(STORES.projects.name, id);
}

/** "Delete all strips": empties the wall and every stored photo with it. */
export async function deleteAllProjects(): Promise<void> {
  await idbClear(STORES.projects.name);
  await idbClear(STORES.photos.name);
}

/** What the wall holds: how many strips, and how much of it is photo blobs
 *  (the by-far biggest cost — full-size JPEGs at quality 0.92). */
export async function photosUsage(): Promise<{ strips: number; photoBytes: number }> {
  const projects = await idbAll<SavedProject>(STORES.projects.name);
  let photoBytes = 0;
  await idbEach<SavedPhoto>(STORES.photos.name, (p) => {
    photoBytes += p.blob?.size ?? 0;
  });
  return { strips: projects.length, photoBytes };
}

export async function getPhotoBlob(id: string): Promise<Blob | undefined> {
  const p = await idbGet<SavedPhoto>(STORES.photos.name, id);
  return p?.blob;
}

export async function renameProject(id: string, name: string): Promise<void> {
  const p = await getProject(id);
  if (!p) return;
  await idbPut<SavedProject>(STORES.projects.name, { ...p, name, updatedAt: Date.now() });
}

// A copy shares nothing with the original: it gets its own photo records.
export async function duplicateProject(id: string): Promise<SavedProject | undefined> {
  const p = await getProject(id);
  if (!p) return undefined;
  const now = Date.now();
  const newId = uid("proj");
  const photoIds: string[] = [];
  for (let i = 0; i < p.photoIds.length; i += 1) {
    const record = await idbGet<SavedPhoto>(STORES.photos.name, p.photoIds[i]);
    if (!record) continue;
    const newPid = uid("photo");
    await idbPut<SavedPhoto>(STORES.photos.name, {
      id: newPid,
      blob: record.blob,
      projectId: newId,
      slotIndex: record.slotIndex,
      createdAt: now,
    });
    photoIds.push(newPid);
  }
  const copy: SavedProject = {
    ...p,
    id: newId,
    name: `${p.name} copy`,
    photoIds,
    createdAt: now,
    updatedAt: now,
  };
  await idbPut<SavedProject>(STORES.projects.name, copy);
  return copy;
}
