// Sunday Archive — shared types
// Derived from layouts.v2.json (schema v2) and templates/*.json (schema v1).

export type LayoutId = "1x1" | "2x1" | "3x1" | "4x1" | "2x2" | "2x3" | "4x2";
// The shape every cut keeps: landscape 4:3 (photo-booth classic), portrait
// 3:4, square 1:1. Applies to every layout and every template.
export type ShapeId = "landscape" | "portrait" | "square";

export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasDef {
  w: number;
  h: number;
}

// v2 layout: keyed by "layoutId:shapeId". Each layout has slots (fixed-size
// photos in the shape's ratio), plus optional header and footer zones for
// spare height.
export interface LayoutEntry {
  canvas: string;
  gap?: number;
  slots: SlotRect[];
  header?: ZoneRect;
  footer?: ZoneRect;
}

export interface LayoutsFileV2 {
  schemaVersion: 2;
  dpi: number;
  note?: string;
  canvases: Record<string, CanvasDef>;
  layouts: Record<string, LayoutEntry>;
}

// Template schema v1 (+ the optional family, isNew and photoGrade fields).
export type Audience = "soft" | "men" | "unisex";
export type Category =
  | "Cute"
  | "Film"
  | "Picnic"
  | "Frills"
  | "Minimal"
  | "Y2K"
  | "Holiday";

// Six style families (redesign brief). Every built-in template carries one;
// Select groups the style rolls by it.
export type Family = "sky" | "soft" | "film" | "gallery" | "fresh" | "scrapbook" | "holiday";
// A family's default look for the photos, the four grades of the brief:
// soft (Soft), warm film (Scrapbook), clean (Gallery, Fresh), cool (Sky, Film).
export type PhotoGrade = "soft" | "warm-film" | "clean" | "cool";

export type OverlayType =
  | "pattern"
  | "linear-gradient"
  | "radial-gradient"
  | "solid";

export interface Overlay {
  type: OverlayType;
  pattern?: string;
  color?: string;
  secondaryColor?: string;
  scale?: number;
  rotation?: number;
  opacity?: number;
  // Linear gradient.
  angle?: number;
  stops?: Array<[string, number]>;
  // Radial gradient (cx/cy/radius variant — used by editor-created gradients).
  cx?: number;
  cy?: number;
  radius?: number;
  // Radial gradient (at: [x,y] variant — used by the asset pack templates).
  // `color` becomes the center color and fades to transparent at `radius`.
  at?: [number, number];
}

export interface TemplateBackground {
  base: string;
  overlays: Overlay[];
}

export interface PhotoFrame {
  borderColor: string;
  borderWidth: number;
  cornerRadius: number;
  shadow: { color: string; blur: number; x: number; y: number } | null;
}

export type ElementType = "sticker" | "frill" | "text" | "image" | "photo-slot" | "background";

export interface BaseElement {
  id: string;
  type: ElementType;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
  visible?: boolean;
}

export interface StickerElement extends BaseElement {
  type: "sticker";
  asset: string;
  // Corner rule (brief): anchored stickers hang from a corner with a margin
  // instead of copied coordinates; the renderer resolves the position against
  // the current canvas. Dragging the sticker in the studio clears the anchor.
  anchor?: "tl" | "tr" | "bl" | "br" | "tc";
  margin?: number;
}

export interface FrillElement extends BaseElement {
  type: "frill";
  asset: string;
  edge: "sides" | "top" | "bottom" | "frame";
}

export interface TextElement extends BaseElement {
  type: "text";
  text: string;
  align?: "left" | "center" | "right";
  fontFamily?: string;
  fontStyle?: string;
  fontWeight?: number;
  fontSize?: number;
  letterSpacing?: number;
  lineHeight?: number;
  color?: string;
  background?: string;
  padding?: [number, number];
  shadow?: { color: string; blur: number; x: number; y: number };
  outline?: { color: string; width: number };
}

export interface ImageElement extends BaseElement {
  type: "image";
  src: string; // object URL or data URL
}

export interface PhotoSlotElement extends BaseElement {
  type: "photo-slot";
  slotId: string;
  photoIndex: number;
  shape?: "square" | "rounded" | "circle" | "oval" | "scallop";
  borderColor?: string;
  borderWidth?: number;
  cornerRadius?: number;
  shadow?: { color: string; blur: number; x: number; y: number } | null;
  zoom?: number;
  panX?: number;
  panY?: number;
  filter?: "none" | "warm" | "film" | "bw" | "soft" | "cool";
}

export interface BackgroundElement extends BaseElement {
  type: "background";
  base: string;
  overlays: Overlay[];
}

export type AnyElement =
  | StickerElement
  | FrillElement
  | TextElement
  | ImageElement
  | PhotoSlotElement
  | BackgroundElement;

export interface TemplateFile {
  schemaVersion: 1;
  id: string;
  name: string;
  audience: Audience;
  category: Category;
  family?: Family;
  // Recently added look: Select shows a "New" badge on its roll.
  isNew?: boolean;
  photoGrade?: PhotoGrade;
  tags: string[];
  layout: { id: LayoutId; shape: ShapeId };
  background: TemplateBackground;
  photoFrame: PhotoFrame;
  elements: AnyElement[];
  note?: string;
}

export interface TemplateIndex {
  schemaVersion: 1;
  count: number;
  templates: string[];
}
