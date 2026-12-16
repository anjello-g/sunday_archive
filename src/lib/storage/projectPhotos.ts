// Photos of a saved strip, ready for the renderer or the session store.

import type { PhotoSource } from "@/lib/rendering/renderer";
import { getPhotoBlob, type SavedProject } from "./projects";

function decode(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("A saved photo could not be decoded"));
    };
    img.src = url;
  });
}

/**
 * The photos of a saved strip in slot order (cut 1 first). Each keeps the blob
 * it came from, so saving the strip again does not re-encode it. A photo whose
 * record is missing is skipped.
 */
export async function loadProjectPhotos(
  project: Pick<SavedProject, "photoIds" | "slotIndexes">
): Promise<PhotoSource[]> {
  const slots = project.slotIndexes ?? project.photoIds.map((_, i) => i);
  const loaded = await Promise.all(
    project.photoIds.map(async (id, i) => {
      const blob = await getPhotoBlob(id);
      if (!blob) return null;
      try {
        const img = await decode(URL.createObjectURL(blob));
        return { img, width: img.naturalWidth, height: img.naturalHeight, blob, slotIndex: slots[i] ?? i };
      } catch (err) {
        console.error("[projectPhotos]", err);
        return null;
      }
    })
  );
  return loaded
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .map(({ img, width, height, blob }) => ({ img, width, height, blob }));
}
