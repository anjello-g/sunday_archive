// Sunday Archive — renderer shared types.
// PhotoSource and RenderOptions live here so the drawing modules can import
// them without a cycle; renderer.ts re-exports the same names.

import type { AnyElement, LayoutId, PhotoFrame, ShapeId, TemplateFile } from "@/types";
import type { PhotoImage } from "./photoBitmapCache";

export interface PhotoSource {
  // Either an HTMLImageElement ready to draw, or a Blob URL still loading.
  img: HTMLImageElement | null;
  width: number;
  height: number;
  // The file the photo came from, when there is one (camera shot, saved strip,
  // upload). Saving keeps it as it is instead of re-encoding the canvas.
  blob?: Blob;
  // A copy decoded at editor size (usePreviewPhotos). Only the studio sets
  // it, and only the renderer reads it: the editor draws the preview, every
  // export and save still draws the full photo.
  preview?: PhotoImage;
}

export interface RenderOptions {
  template: TemplateFile;
  layoutId: LayoutId;
  shapeId: ShapeId;
  photos: (PhotoSource | null)[];
  // Element-level overrides from the editor. If absent, the template's own
  // elements are used (so the same renderer powers preview AND export).
  elementsOverride?: AnyElement[];
  // When false, background overlays are skipped — used to export a
  // transparent PNG of just the photo composition.
  drawBackground?: boolean;
  // Optional safe-margin guide for the editor.
  drawSafeMargin?: boolean;
  // Photo frame defaults for slots that don't override.
  photoFrame?: PhotoFrame;
}
