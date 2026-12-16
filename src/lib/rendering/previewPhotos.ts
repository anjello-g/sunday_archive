// Sunday Archive — photos decoded at editor size.
//
// A photo from the booth is up to 1600 px on its long edge, a strip loaded
// from a saved project even larger. The editor only ever shows it a few
// hundred pixels wide, so drawing the full image on every render spends
// memory bandwidth and battery on detail nobody sees. The editor draws from
// a bitmap decoded once at about 1200 px on the long edge (the long edge a
// 2x export of the largest slot needs); export and saving keep the original
// photo, so print quality does not change.

import { useEffect, useMemo, useState } from "react";
import type { PhotoImage } from "./photoBitmapCache";
import type { PhotoSource } from "./types";

export const PREVIEW_LONG_EDGE = 1200;

// One preview per photo object for as long as the photo lives.
const cache = new WeakMap<PhotoSource, PhotoImage>();

async function decode(photo: PhotoSource): Promise<PhotoImage | null> {
  const img = photo.img;
  const longEdge = Math.max(photo.width || 0, photo.height || 0);
  if (img && longEdge > 0 && longEdge <= PREVIEW_LONG_EDGE) return img; // already small enough
  if (typeof createImageBitmap !== "function") return img;
  const source: Blob | HTMLImageElement | null = photo.blob ?? img;
  if (!source) return null;
  // Only the long edge is given: the browser keeps the aspect ratio, and a
  // photo held sideways in its file comes out the right way round either way.
  const resize =
    photo.width >= photo.height
      ? { resizeWidth: PREVIEW_LONG_EDGE }
      : { resizeHeight: PREVIEW_LONG_EDGE };
  try {
    return await createImageBitmap(source, { ...resize, resizeQuality: "high" });
  } catch {
    return img; // an old browser without the resize options, or a bad file
  }
}

// A photo whose preview is known, with it attached for the renderer.
function withPreview(photo: PhotoSource | null, preview: PhotoImage | null | undefined): PhotoSource | null {
  return photo && preview ? { ...photo, preview } : photo;
}

// The previews decoded so far for the photos being drawn.
interface Decoded {
  for: readonly (PhotoSource | null)[];
  list: (PhotoImage | null)[];
}

/**
 * The photos to draw in the editor: each with a preview-sized bitmap once it
 * is decoded. The second value is false until every photo has one, so a
 * screen can wait for it and draw the strip once.
 */
export function usePreviewPhotos(
  photos: readonly (PhotoSource | null)[]
): [out: (PhotoSource | null)[], ready: boolean] {
  const [decoded, setDecoded] = useState<Decoded | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all(photos.map((photo) => (photo ? cache.get(photo) ?? decode(photo) : Promise.resolve(null)))).then(
      (list) => {
        if (!live) return;
        list.forEach((bitmap, i) => {
          const photo = photos[i];
          if (photo && bitmap) cache.set(photo, bitmap);
        });
        setDecoded({ for: photos, list });
      }
    );
    return () => {
      live = false;
    };
  }, [photos]);

  const current = decoded?.for === photos ? decoded : null;
  const out = useMemo(
    () => photos.map((photo, i) => withPreview(photo, current?.list[i] ?? (photo ? cache.get(photo) : null))),
    [photos, current]
  );
  const ready =
    current !== null || photos.every((p) => !p || cache.has(p) || (!p.img && !p.blob));
  return [out, ready];
}
