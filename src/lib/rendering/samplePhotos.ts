"use client";

// The six booth-style sample portraits every preview shows (brief: "Always
// preview with a sample set"). They are AI-generated pictures of fictional
// people; docs/SAMPLES.md says where to swap in your own photographs.
// Loading is async, so callers either await loadSamplePhotos() once and then
// read the decoded cache with getSamplePhotos(), or use useSamplePhotos().

import { useEffect, useState } from "react";
import type { PhotoSource } from "@/lib/rendering/renderer";

export const SAMPLE_COUNT = 6;

const sampleUrl = (i: number) => `/assets/samples/sample-${i + 1}.jpg`;

let cache: PhotoSource[] = [];
let pending: Promise<PhotoSource[]> | null = null;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Sample photo did not load: ${url}`));
    img.src = url;
  });
}

/**
 * Decodes all six portraits once and caches them. Resolves to whatever decoded:
 * a preview keeps working with fewer photos if one file fails. A later call
 * retries the missing ones.
 */
export async function loadSamplePhotos(): Promise<PhotoSource[]> {
  if (cache.length === SAMPLE_COUNT) return cache;
  if (!pending) {
    pending = Promise.all(
      Array.from({ length: SAMPLE_COUNT }, (_, i) =>
        loadImage(sampleUrl(i))
          .then((img): PhotoSource => ({ img, width: img.naturalWidth, height: img.naturalHeight }))
          .catch((err: unknown): PhotoSource | null => {
            console.error("[samplePhotos]", err);
            return null;
          })
      )
    ).then((list) => {
      cache = list.filter((p): p is PhotoSource => p !== null);
      pending = null;
      return cache;
    });
  }
  return pending;
}

/** Decoded samples already in memory, in slot order. Empty until the first load. */
export function getSamplePhotos(): PhotoSource[] {
  return cache;
}

/** Samples for a component: starts empty, fills when the portraits decoded. */
export function useSamplePhotos(): PhotoSource[] {
  const [photos, setPhotos] = useState<PhotoSource[]>(getSamplePhotos);
  useEffect(() => {
    let alive = true;
    loadSamplePhotos().then((list) => {
      if (alive) setPhotos(list);
    });
    return () => {
      alive = false;
    };
  }, []);
  return photos;
}
