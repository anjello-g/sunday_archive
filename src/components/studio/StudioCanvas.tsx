"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { renderStrip, awaitFonts, loadAssetImage, awaitImage, resolveElementBox, type PhotoSource } from "@/lib/rendering/renderer";
import type { TemplateFile, LayoutId, ShapeId, AnyElement } from "@/types";
import { getCanvasForLayout, getSlots } from "@/lib/layouts";

interface StudioCanvasProps {
  template: TemplateFile;
  layoutId: LayoutId;
  shapeId: ShapeId;
  photos: PhotoSource[];
  elements: AnyElement[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveElement: (id: string, x: number, y: number, size?: { w: number; h: number }) => void;
  onScaleElement: (id: string, width: number, height: number, rotation: number) => void;
  /** Drag a photo from one slot onto another to swap the two. */
  onSwapPhotos: (a: number, b: number) => void;
}

// The studio canvas aims for the highest crisp preview the device supports.
// CSS size is capped to fit the column; canvas backing-store multiplies by
// devicePixelRatio so retina screens get a sharp render.
const MAX_DISPLAY_WIDTH_CSS = 320;
const MAX_DISPLAY_HEIGHT_CSS = 640;

interface HitRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

function buildHitRects(elements: AnyElement[], canvasW: number, canvasH: number): HitRect[] {
  const rects: HitRect[] = [];
  for (const el of elements) {
    if (el.type === "background") continue;
    if (el.visible === false) continue;
    // Anchored stickers are positioned by rule, and the renderer may step
    // one aside from the text — resolve the same box the renderer draws so
    // hit-testing matches the picture.
    const box = resolveElementBox(el, canvasW, canvasH);
    rects.push({ id: el.id, x: box.x, y: box.y, w: box.w, h: box.h, rotation: el.rotation ?? 0 });
  }
  return rects;
}

// Convert a pointer's clientX/Y to canvas-pixel coords, then to 300dpi
// canvas-space coords (e.g. 600×1800) so we can hit-test against slot coords.
function pointerToCanvasSpace(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement,
  displayScale: number
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) / rect.width;
  const py = (clientY - rect.top) / rect.height;
  return { x: px * canvas.width / displayScale, y: py * canvas.height / displayScale };
}

function pointInRotatedRect(
  px: number,
  py: number,
  rect: HitRect
): boolean {
  // Translate point into the rect's local frame (un-rotate around rect center).
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const cos = Math.cos((-rect.rotation * Math.PI) / 180);
  const sin = Math.sin((-rect.rotation * Math.PI) / 180);
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx * cos - dy * sin + cx;
  const ly = dx * sin + dy * cos + cy;
  // Allow a 12-px tap padding around small stickers/text for finger taps.
  const pad = 12;
  return (
    lx >= rect.x - pad &&
    lx <= rect.x + rect.w + pad &&
    ly >= rect.y - pad &&
    ly <= rect.y + rect.h + pad
  );
}

export function StudioCanvas({
  template,
  layoutId,
  shapeId,
  photos,
  elements,
  selectedId,
  onSelect,
  onMoveElement,
  onScaleElement,
  onSwapPhotos,
}: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cssSize, setCssSize] = useState({ w: 240, h: 620 });
  const [displayScale, setDisplayScale] = useState(0.4);
  const [ready, setReady] = useState(false);
  // assetsVersion increments each time sticker/frill assets finish loading.
  // This forces the render effect to re-run after a newly-added sticker or
  // frill's image finishes loading, so it actually appears on the canvas.
  const [assetsVersion, setAssetsVersion] = useState(0);
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;

  // Compute CSS size + displayScale on mount and resize.
  useEffect(() => {
    const compute = () => {
      const container = containerRef.current;
      if (!container) return;
      const cv = getCanvasForLayout(layoutId, shapeId);
      const availW = Math.min(MAX_DISPLAY_WIDTH_CSS, container.clientWidth - 16);
      const availH = Math.min(MAX_DISPLAY_HEIGHT_CSS, container.clientHeight - 16);
      const ratio = cv.w / cv.h;
      let cssW = availW;
      let cssH = cssW / ratio;
      if (cssH > availH) {
        cssH = availH;
        cssW = cssH * ratio;
      }
      setCssSize({ w: Math.round(cssW), h: Math.round(cssH) });
      setDisplayScale(cssW / cv.w);
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, [layoutId, shapeId]);

  // Preload sticker/frill assets before first render, and whenever a new
  // sticker/frill is added to the elements list.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await awaitFonts();
      const assets = Array.from(
        new Set(
          [...template.elements, ...elements]
            .filter((el) => el.type === "sticker" || el.type === "frill")
            .map((el) => (el as any).asset as string)
        )
      );
      await Promise.all(
        assets.map((p) => {
          const img = loadAssetImage(p);
          return awaitImage(img);
        })
      );
      if (cancelled) return;
      setReady(true);
      // Bump assetsVersion to force the render effect to re-run now that
      // newly-added sticker/frill images are loaded.
      setAssetsVersion((v) => v + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [template, elements]);

  // Render on every change. Canvas backing-store = CSS size × DPR for crisp.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const cv = getCanvasForLayout(layoutId, shapeId);
    const backingW = Math.max(1, Math.round(cssSize.w * dpr));
    const backingH = Math.max(1, Math.round(cssSize.h * dpr));
    if (canvas.width !== backingW) canvas.width = backingW;
    if (canvas.height !== backingH) canvas.height = backingH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderStrip(ctx, {
      template,
      layoutId,
      shapeId,
      photos,
      elementsOverride: elements,
      drawSafeMargin: !!selectedId,
    });
  }, [template, layoutId, shapeId, photos, elements, cssSize, dpr, ready, selectedId, assetsVersion]);

  // --- Pointer-event gestures (Phase 4 iPad notes) ---
  const pointers = useRef<Map<number, { x: number; y: number; id: number }>>(new Map());
  const dragStart = useRef<{
    px: number;
    py: number;
    elX: number;
    elY: number;
    elW: number;
    elH: number;
    elRot: number;
  } | null>(null);
  const pinchStart = useRef<{
    dist: number;
    angle: number;
    elW: number;
    elH: number;
    elRot: number;
  } | null>(null);
  const movedRef = useRef(false);
  // Snap guides: the canvas centre and the slot centres attract a dragged
  // element; the guide lines and a light haptic say when it takes.
  const [guides, setGuides] = useState<{ v: number | null; h: number | null }>({ v: null, h: null });
  // Photo drag: a photo dragged onto another slot swaps the two photos.
  const slotDrag = useRef<number | null>(null);
  const [swapTarget, setSwapTarget] = useState<number | null>(null);
  const hapticRef = useRef("");
  const buzz = useCallback((key: string) => {
    if (hapticRef.current === key) return;
    hapticRef.current = key;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(8);
  }, []);

  const hitTest = useCallback(
    (clientX: number, clientY: number): string | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const cv = getCanvasForLayout(layoutId, shapeId);
      const pt = pointerToCanvasSpace(clientX, clientY, canvas, displayScale);
      // Top-most first: iterate elements in reverse document order.
      const rects = buildHitRects(elements, cv.w, cv.h).reverse();
      for (const r of rects) {
        if (pointInRotatedRect(pt.x, pt.y, r)) return r.id;
      }
      // Photo slot hit-test using layouts.v2.json slots (positional — no id field).
      const slots = getSlots(layoutId, shapeId);
      for (let i = slots.length - 1; i >= 0; i--) {
        const s = slots[i];
        if (pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h) {
          return `photo-${i + 1}`;
        }
      }
      return null;
    },
    [elements, layoutId, shapeId, displayScale]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, id: e.pointerId });
      movedRef.current = false;

      // First pointer: hit-test for selection.
      if (pointers.current.size === 1) {
        const id = hitTest(e.clientX, e.clientY);
        if (id) {
          onSelect(id);
          const el = elements.find((x) => x.id === id);
          const slotMatch = /^photo-(\d+)$/.exec(id);
          slotDrag.current = slotMatch ? parseInt(slotMatch[1], 10) - 1 : null;
          if (el && el.locked !== true) {
            // Dragged from the box it is drawn in: a corner-anchored sticker
            // carries no coordinates of its own.
            const cv = getCanvasForLayout(layoutId, shapeId);
            const box = resolveElementBox(el, cv.w, cv.h);
            dragStart.current = {
              px: e.clientX,
              py: e.clientY,
              elX: box.x,
              elY: box.y,
              elW: box.w,
              elH: box.h,
              elRot: el.rotation ?? 0,
            };
          }
        } else {
          onSelect(null);
        }
      }

      // Two-finger pinch start.
      if (pointers.current.size === 2 && selectedId) {
        const pts = Array.from(pointers.current.values());
        const dx = pts[0].x - pts[1].x;
        const dy = pts[0].y - pts[1].y;
        const el = elements.find((x) => x.id === selectedId);
        pinchStart.current = {
          dist: Math.hypot(dx, dy),
          angle: Math.atan2(dy, dx),
          elW: el?.width ?? 100,
          elH: el?.height ?? 100,
          elRot: el?.rotation ?? 0,
        };
        dragStart.current = null;
      }
    },
    [elements, selectedId, hitTest, onSelect, layoutId, shapeId]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, id: e.pointerId });
      if (!selectedId) return;

      if (pointers.current.size === 1 && slotDrag.current !== null) {
        // A photo is being dragged: find the slot it would swap with.
        const canvas = canvasRef.current;
        if (!canvas) return;
        const cv = getCanvasForLayout(layoutId, shapeId);
        const pt = pointerToCanvasSpace(e.clientX, e.clientY, canvas, displayScale);
        const slots = getSlots(layoutId, shapeId);
        let best = -1;
        let bestD = Infinity;
        slots.forEach((sl, i) => {
          if (i === slotDrag.current) return;
          const d = Math.hypot(pt.x - (sl.x + sl.w / 2), pt.y - (sl.y + sl.h / 2));
          if (d < Math.max(sl.w, sl.h) * 0.6 && d < bestD) {
            best = i;
            bestD = d;
          }
        });
        setSwapTarget(best >= 0 ? best : null);
        if (best >= 0) buzz(`swap-${best}`);
        else hapticRef.current = "";
        return;
      }
      if (pointers.current.size === 1 && dragStart.current) {
        const start = dragStart.current;
        const dx = e.clientX - start.px;
        const dy = e.clientY - start.py;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) movedRef.current = true;
        // Convert CSS px delta to canvas-space delta.
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        // 1 CSS pixel = (cv.w / rect.width) canvas units.
        const cv = getCanvasForLayout(layoutId, shapeId);
        const unit = cv.w / rect.width;
        let x = start.elX + dx * unit;
        let y = start.elY + dy * unit;
        // Snap guides: the canvas centre and the slot centres attract the
        // element's centre within 8 canvas units (about 2 mm on the strip).
        const slots = getSlots(layoutId, shapeId);
        const targetsX = [cv.w / 2, ...slots.map((sl) => sl.x + sl.w / 2)];
        const targetsY = [cv.h / 2, ...slots.map((sl) => sl.y + sl.h / 2)];
        const SNAP = 8;
        let gv: number | null = null;
        let gh: number | null = null;
        for (const t of targetsX) {
          if (Math.abs(x + start.elW / 2 - t) < SNAP) {
            x = t - start.elW / 2;
            gv = t;
            break;
          }
        }
        for (const t of targetsY) {
          if (Math.abs(y + start.elH / 2 - t) < SNAP) {
            y = t - start.elH / 2;
            gh = t;
            break;
          }
        }
        setGuides({ v: gv, h: gh });
        if (gv !== null || gh !== null) buzz(`snap-${gv}-${gh}`);
        else hapticRef.current = "";
        onMoveElement(selectedId, x, y, { w: start.elW, h: start.elH });
      } else if (pointers.current.size >= 2 && pinchStart.current) {
        const pts = Array.from(pointers.current.values()).slice(0, 2);
        const dx = pts[0].x - pts[1].x;
        const dy = pts[0].y - pts[1].y;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const start = pinchStart.current;
        const factor = dist / start.dist;
        const rotDelta = ((angle - start.angle) * 180) / Math.PI;
        onScaleElement(selectedId, start.elW * factor, start.elH * factor, start.elRot + rotDelta);
      }
    },
    [selectedId, layoutId, shapeId, displayScale, onMoveElement, onScaleElement, buzz]
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const canvas = canvasRef.current;
      if (canvas && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinchStart.current = null;
      dragStart.current = null;
      if (slotDrag.current !== null && swapTarget !== null && swapTarget !== slotDrag.current) {
        onSwapPhotos(slotDrag.current, swapTarget);
      }
      slotDrag.current = null;
      setSwapTarget(null);
      setGuides({ v: null, h: null });
      hapticRef.current = "";
    },
    [onSwapPhotos, swapTarget]
  );

  // Selection overlay: 4 corner square handles, per Studio.dc.html mockup.
  const sel = selectedId ? elements.find((el) => el.id === selectedId) : null;
  const cv = getCanvasForLayout(layoutId, shapeId);
  const slotRects = getSlots(layoutId, shapeId);
  // Find the selection rect — element coords if a non-photo element, or the
  // slot rect if a photo slot is selected. v2 slots are positional — match
  // by the slotId pattern "photo-N" → index N-1.
  let selCss: { left: number; top: number; width: number; height: number; transform: string } | null = null;
  if (sel) {
    if (sel.type === "photo-slot") {
      const slotId = (sel as any).slotId as string;
      const match = /^photo-(\d+)$/.exec(slotId);
      const idx = match ? parseInt(match[1], 10) - 1 : -1;
      const slot = idx >= 0 && idx < slotRects.length ? slotRects[idx] : null;
      if (slot) {
        selCss = {
          left: slot.x * displayScale,
          top: slot.y * displayScale,
          width: slot.w * displayScale,
          height: slot.h * displayScale,
          transform: `rotate(${sel.rotation ?? 0}deg)`,
        };
      }
    } else {
      const box = resolveElementBox(sel, cv.w, cv.h);
      selCss = {
        left: box.x * displayScale,
        top: box.y * displayScale,
        width: box.w * displayScale,
        height: box.h * displayScale,
        transform: `rotate(${sel.rotation ?? 0}deg)`,
      };
    }
  }
  void cv;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 flex items-center justify-center no-touch-scroll"
      style={{ minHeight: 360 }}
    >
      <div className="relative" style={{ width: cssSize.w, height: cssSize.h }}>
        <canvas
          ref={canvasRef}
          className="block rounded-lg shadow-paper touch-none select-none"
          style={{
            width: cssSize.w,
            height: cssSize.h,
            background: template.background.base,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {guides.v !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-blue"
            style={{ left: guides.v * displayScale, opacity: 0.7 }}
          />
        )}
        {guides.h !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 h-px bg-blue"
            style={{ top: guides.h * displayScale, opacity: 0.7 }}
          />
        )}
        {swapTarget !== null && slotRects[swapTarget] && (
          <div
            aria-hidden
            className="pointer-events-none absolute border-2 border-dashed border-blue"
            style={{
              left: slotRects[swapTarget].x * displayScale,
              top: slotRects[swapTarget].y * displayScale,
              width: slotRects[swapTarget].w * displayScale,
              height: slotRects[swapTarget].h * displayScale,
            }}
          />
        )}
        {selCss && (
          <div
            aria-hidden
            className="absolute pointer-events-none"
            style={{
              left: selCss.left,
              top: selCss.top,
              width: selCss.width,
              height: selCss.height,
              transform: selCss.transform,
              transformOrigin: "center",
              border: "2px solid #5B7FA6",
              boxSizing: "border-box",
            }}
          >
            {/* 4 corner square handles per Studio.dc.html */}
            <Handle corner="tl" />
            <Handle corner="tr" />
            <Handle corner="bl" />
            <Handle corner="br" />
          </div>
        )}
      </div>
    </div>
  );
}

function Handle({ corner }: { corner: "tl" | "tr" | "bl" | "br" }) {
  const pos: Record<typeof corner, React.CSSProperties> = {
    tl: { left: -5, top: -5 },
    tr: { right: -5, top: -5 },
    bl: { left: -5, bottom: -5 },
    br: { right: -5, bottom: -5 },
  };
  return (
    <span
      className="absolute"
      style={{
        width: 8,
        height: 8,
        background: "#FFFEFC",
        border: "1.5px solid #5B7FA6",
        ...pos[corner],
      }}
    />
  );
}
