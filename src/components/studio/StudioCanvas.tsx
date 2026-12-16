"use client";

// The strip on the studio desk.
//
// Battery: the strip is drawn at most once per animation frame, never while
// the tab is hidden, and never because something was selected (the safe
// margin is a DOM overlay). While a finger moves an element only a light
// overlay moves, through a transform the compositor applies on the GPU; the
// store is written once, on release (dragSession). Photos are drawn from a
// preview-sized copy (usePreviewPhotos) with their look cached.
//
// Touch: everything on the strip is at least 44 CSS px across to the finger
// (hitTest), frills are picked on the band they draw, the active element is
// kept in a ref set on pointer-down (never read from stale props), the
// handles are 28 px wide with 44 px hit areas, a drag starts after 6 px, and
// a tap on the same spot again selects the next thing underneath.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CopyPlus, RotateCw, X } from "lucide-react";
import {
  renderStrip,
  awaitFonts,
  fontUsesFor,
  loadAssetImage,
  awaitImage,
  resolveElementBox,
  resolveTextBox,
  resolveTextLine,
  type PhotoSource,
} from "@/lib/rendering/renderer";
import { drawSticker, drawImage, drawText } from "@/lib/rendering/draw";
import { usePreviewPhotos } from "@/lib/rendering/previewPhotos";
import { getCanvasForLayout, getSlots, SAFE_MARGIN_PX } from "@/lib/layouts";
import { buildHitTargets, frillBands, hitTest } from "@/lib/studio/hitTest";
import { DragSession, type DragGeometry } from "@/lib/studio/dragSession";
import { bumpRenderCounter, readRenderCounter } from "@/lib/studio/renderCounter";
import type {
  TemplateFile,
  LayoutId,
  ShapeId,
  AnyElement,
  FrillElement,
  PhotoSlotElement,
} from "@/types";

interface StudioCanvasProps {
  template: TemplateFile;
  layoutId: LayoutId;
  shapeId: ShapeId;
  photos: PhotoSource[];
  elements: AnyElement[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** A move, resize or rotation finished: one gesture, one undo step. */
  onTransform: (id: string, geometry: DragGeometry) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  /** Drag a photo from one slot onto another to swap the two. */
  onSwapPhotos: (a: number, b: number) => void;
}

// A phone uses all the room above the tool sheet; wider screens keep the
// strip at desk size.
const PHONE_MAX_WIDTH = 640;
const MAX_DISPLAY_WIDTH_CSS = 320;
const MAX_DISPLAY_HEIGHT_CSS = 640;
// Above 2 the preview costs battery for detail a finger cannot see.
const MAX_DPR = 2;
// A dragged element's centre snaps to these lines within this many units.
const SNAP_UNITS = 8;
// The selection frame is never smaller than this, so its handles do not
// collapse onto each other.
const MIN_FRAME_CSS = 56;
// A tap counts as "the same spot" within this many CSS px.
const SAME_TAP_CSS = 20;
// Room the delete and duplicate pair needs above the frame (44 px + a gap).
const TOOLS_ROOM_CSS = 60;

type HandleGesture = "drag" | "corner" | "rotate" | "pinch";

interface HandleGestureState {
  kind: HandleGesture;
  session: DragSession;
  /** Element centre (corner and rotate) or finger midpoint (pinch), client px. */
  pivot: { x: number; y: number };
  /** Distance and angle from the pivot when the gesture began. */
  r0: number;
  a0: number;
}

type Gesture = HandleGestureState | { kind: "photo"; from: number };

interface Guides {
  v: number | null;
  h: number | null;
}

/** The box an element is drawn in: a text line where the planner put it. */
function boxOf(el: AnyElement, cw: number, ch: number) {
  return el.type === "text" ? resolveTextBox(el, cw, ch) : resolveElementBox(el, cw, ch);
}

function isMovable(el: AnyElement | null | undefined): el is AnyElement {
  return !!el && el.locked !== true && el.type !== "frill" && el.type !== "photo-slot";
}

function wrapDegrees(deg: number): number {
  return ((deg + 540) % 360) - 180;
}

function subscribeToNothing() {
  return () => {};
}

// The handles leave a free 44 px square in the middle of the frame, so a
// finger there drags a small element instead of catching a handle (see the
// --handle-out rule in the stylesheet): 0 for a frame of 88 px or more.
function handleOutset(w: number, h: number): number {
  return Math.max(0, (88 - w) / 2, (88 - h) / 2);
}

export function StudioCanvas({
  template,
  layoutId,
  shapeId,
  photos,
  elements,
  selectedId,
  onSelect,
  onTransform,
  onDelete,
  onDuplicate,
  onSwapPhotos,
}: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const ghostInnerRef = useRef<HTMLDivElement | null>(null);
  const ghostCanvasRef = useRef<HTMLCanvasElement | null>(null);
  // What the ghost's canvas shows: the element and where it was when the
  // gesture began.
  const ghostSpecRef = useRef<{ el: AnyElement; geometry: DragGeometry; cssW: number; cssH: number } | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const [cssSize, setCssSize] = useState({ w: 240, h: 620 });
  const [displayScale, setDisplayScale] = useState(0.4);
  const [dpr, setDpr] = useState(1);
  const [ready, setReady] = useState(false);
  // Bumped when an asset finished loading after the first draw, so the
  // strip is drawn again with it.
  const [assetsVersion, setAssetsVersion] = useState(0);
  const [guides, setGuides] = useState<Guides>({ v: null, h: null });
  const [swapTarget, setSwapTarget] = useState<number | null>(null);
  const [renderCount, setRenderCount] = useState(0);

  const cv = getCanvasForLayout(layoutId, shapeId);
  const slots = useMemo(() => getSlots(layoutId, shapeId), [layoutId, shapeId]);
  const s = displayScale;

  // The photos the editor draws: preview-sized copies once decoded.
  const [previewPhotos, previewsReady] = usePreviewPhotos(photos);

  // --- Refs that mirror the latest props and state (read by callbacks) ---
  const readyRef = useRef(false);
  const previewsReadyRef = useRef(false);
  const displayScaleRef = useRef(displayScale);
  const selectedIdRef = useRef(selectedId);
  const callbacksRef = useRef({ onSelect, onTransform, onDelete, onDuplicate, onSwapPhotos });
  const inputsRef = useRef({ template, layoutId, shapeId, photos: previewPhotos, elements, cssSize, dpr });
  const fontUsesRef = useRef(fontUsesFor(elements));
  const guidesRef = useRef<Guides>({ v: null, h: null });
  const swapTargetRef = useRef<number | null>(null);
  // ?renders=1 shows how many times the strip was drawn (the battery check).
  const showCounter = useSyncExternalStore(
    subscribeToNothing,
    () => new URLSearchParams(window.location.search).get("renders") === "1",
    () => false
  );

  // Synced after each render; read by callbacks and the draw, never by render.
  useEffect(() => {
    readyRef.current = ready;
    previewsReadyRef.current = previewsReady;
    displayScaleRef.current = displayScale;
    selectedIdRef.current = selectedId;
    callbacksRef.current = { onSelect, onTransform, onDelete, onDuplicate, onSwapPhotos };
    inputsRef.current = { template, layoutId, shapeId, photos: previewPhotos, elements, cssSize, dpr };
    fontUsesRef.current = fontUsesFor(elements);
  });

  // --- Size: fit the strip to the free area ----------------------------------
  // On a phone that is everything between the header and the tool sheet (the
  // page sizes this box); on a wider screen the strip keeps its desk size.
  useEffect(() => {
    const compute = () => {
      const box = containerRef.current;
      if (!box) return;
      const def = getCanvasForLayout(layoutId, shapeId);
      const phone = window.innerWidth < PHONE_MAX_WIDTH;
      const availW = Math.max(40, phone ? box.clientWidth : Math.min(MAX_DISPLAY_WIDTH_CSS, box.clientWidth));
      const availH = Math.max(40, phone ? box.clientHeight : Math.min(MAX_DISPLAY_HEIGHT_CSS, box.clientHeight));
      const ratio = def.w / def.h;
      let cssW = availW;
      let cssH = cssW / ratio;
      if (cssH > availH) {
        cssH = availH;
        cssW = cssH * ratio;
      }
      const w = Math.round(cssW);
      const h = Math.round(cssH);
      setCssSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      setDisplayScale((prev) => (prev === w / def.w ? prev : w / def.w));
      setDpr(Math.min(window.devicePixelRatio || 1, MAX_DPR));
    };
    compute();
    const observer = new ResizeObserver(compute);
    if (containerRef.current) observer.observe(containerRef.current);
    window.addEventListener("resize", compute);
    // The visible viewport shrinks when the keyboard opens on iOS.
    const vv = window.visualViewport;
    vv?.addEventListener("resize", compute);
    vv?.addEventListener("scroll", compute);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", compute);
      vv?.removeEventListener("resize", compute);
      vv?.removeEventListener("scroll", compute);
    };
  }, [layoutId, shapeId]);

  // --- Preload: wait for what a draw needs, and only for what is missing ---
  // The effect is keyed on strings (sorted asset paths, the fonts the text
  // uses), not on the elements array, so moving an element never runs it.
  const assetKey = useMemo(
    () =>
      Array.from(
        new Set(
          [...template.elements, ...elements]
            .filter((el) => el.type === "sticker" || el.type === "frill")
            .map((el) => (el as FrillElement).asset)
        )
      )
        .sort()
        .join("|"),
    [template, elements]
  );
  const fontKey = useMemo(
    () => fontUsesFor(elements).map(([font, text]) => `${font}~${text}`).sort().join("\n"),
    [elements]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const first = !readyRef.current;
      if (first) await awaitFonts();
      const imgs = assetKey ? assetKey.split("|").map(loadAssetImage) : [];
      const hasFonts = typeof document !== "undefined" && "fonts" in document;
      const pendingFonts = hasFonts
        ? fontUsesRef.current.filter(([font, text]) => !document.fonts.check(font, text))
        : [];
      const pendingImgs = imgs.filter((img) => !(img.complete && img.naturalWidth > 0));
      // Nothing to wait for: no second draw.
      if (!first && pendingFonts.length === 0 && pendingImgs.length === 0) return;
      await Promise.all([
        ...pendingFonts.map(([font, text]) => document.fonts.load(font, text).catch(() => [])),
        ...pendingImgs.map((img) => awaitImage(img)),
      ]);
      if (cancelled) return;
      if (first) setReady(true);
      else setAssetsVersion((v) => v + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [assetKey, fontKey]);

  // --- Draw: at most once per frame, never in a hidden tab ------------------
  const gestureRef = useRef<Gesture | null>(null);
  const rafRef = useRef(0);
  const dirtyRef = useRef(false);
  const hiddenRef = useRef(false);

  const resetGhost = useCallback(() => {
    const ghost = ghostRef.current;
    if (ghost) {
      ghost.style.transform = "";
      ghost.style.visibility = "hidden";
    }
    if (frameRef.current) frameRef.current.style.visibility = "";
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { template, layoutId, shapeId, photos, elements, cssSize, dpr } = inputsRef.current;
    const backingW = Math.max(1, Math.round(cssSize.w * dpr));
    const backingH = Math.max(1, Math.round(cssSize.h * dpr));
    if (canvas.width !== backingW) canvas.width = backingW;
    if (canvas.height !== backingH) canvas.height = backingH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderStrip(ctx, { template, layoutId, shapeId, photos, elementsOverride: elements });
    bumpRenderCounter();
    if (showCounter) setRenderCount(readRenderCounter());
    // A finished gesture left its overlay where the element was let go; the
    // strip now shows it there, so the overlay goes back to its own place.
    if (!gestureRef.current) resetGhost();
  }, [resetGhost, showCounter]);

  const schedule = useCallback(() => {
    dirtyRef.current = true;
    if (hiddenRef.current || rafRef.current || !readyRef.current || !previewsReadyRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      draw();
    });
  }, [draw]);

  useEffect(() => {
    schedule();
  }, [template, layoutId, shapeId, previewPhotos, elements, cssSize, dpr, ready, assetsVersion, schedule]);

  useEffect(() => {
    const onVisibility = () => {
      hiddenRef.current = document.visibilityState === "hidden";
      if (!hiddenRef.current && dirtyRef.current) schedule();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [schedule]);

  // --- Gestures ---------------------------------------------------------------
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  // The element under the finger right now: set on pointer-down, never read
  // back from props (those can still hold the previous selection).
  const activeIdRef = useRef<string | null>(null);
  // The last tap, so a tap on the same spot again picks the next thing.
  const lastTapRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const tapRef = useRef<{ id: string; next: string | null; x: number; y: number } | null>(null);
  const hapticRef = useRef("");

  const setGuidesIfChanged = (next: Guides) => {
    if (guidesRef.current.v === next.v && guidesRef.current.h === next.h) return;
    guidesRef.current = next;
    setGuides(next);
  };

  const buzz = (key: string) => {
    if (hapticRef.current === key) return;
    hapticRef.current = key;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(8);
  };

  const toCanvas = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * cv.w,
      y: ((clientY - rect.top) / rect.height) * cv.h,
    };
  };

  const geometryOf = (el: AnyElement): DragGeometry => {
    const box = boxOf(el, cv.w, cv.h);
    return { x: box.x, y: box.y, w: box.w, h: box.h, rotation: el.rotation ?? 0 };
  };

  // The overlay that moves instead of the strip. Placed here, painted and
  // shown when the gesture becomes a drag, hidden again after the next draw.
  const placeGhost = (el: AnyElement, geometry: DragGeometry) => {
    const ghost = ghostRef.current;
    const inner = ghostInnerRef.current;
    if (!ghost || !inner) return null;
    const scale = displayScaleRef.current;
    const w = Math.max(geometry.w * scale, MIN_FRAME_CSS);
    const h = Math.max(geometry.h * scale, MIN_FRAME_CSS);
    ghost.style.left = `${(geometry.x + geometry.w / 2) * scale - w / 2}px`;
    ghost.style.top = `${(geometry.y + geometry.h / 2) * scale - h / 2}px`;
    ghost.style.width = `${w}px`;
    ghost.style.height = `${h}px`;
    inner.style.transform = `rotate(${geometry.rotation}deg)`;
    inner.style.setProperty("--handle-out", `${handleOutset(w, h)}px`);
    ghostSpecRef.current = { el, geometry, cssW: w, cssH: h };
    ghost.style.visibility = "hidden";
    return ghost;
  };

  // The element as the strip draws it, on the overlay's own small canvas:
  // the same draw calls, so the copy matches the original pixel for pixel.
  // Drawn once, when the touch becomes a drag — a tap costs nothing.
  const paintGhost = () => {
    const spec = ghostSpecRef.current;
    const canvas = ghostCanvasRef.current;
    if (!spec || !canvas) return;
    const { el, geometry, cssW, cssH } = spec;
    const dpr = inputsRef.current.dpr;
    // Device pixels per canvas unit.
    const k = displayScaleRef.current * dpr;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // The element's centre in the middle of the overlay.
    ctx.setTransform(
      k,
      0,
      0,
      k,
      canvas.width / 2 - (geometry.x + geometry.w / 2) * k,
      canvas.height / 2 - (geometry.y + geometry.h / 2) * k
    );
    const box = { x: geometry.x, y: geometry.y, width: geometry.w, height: geometry.h, rotation: 0 };
    if (el.type === "sticker") {
      drawSticker(ctx, { ...el, anchor: undefined, ...box }, k, cv.w, cv.h, {
        x: geometry.x,
        y: geometry.y,
        w: geometry.w,
        h: geometry.h,
      });
    } else if (el.type === "image") {
      drawImage(ctx, { ...el, ...box }, k, cv.w, cv.h);
    } else if (el.type === "text") {
      drawText(ctx, { ...resolveTextLine(el), ...box }, k);
    }
  };

  const showGhost = () => {
    if (frameRef.current) frameRef.current.style.visibility = "hidden";
    if (ghostRef.current) ghostRef.current.style.visibility = "visible";
  };

  // Snap guides: the strip's centre and the slot centres attract the centre
  // of the dragged element; a line and a light haptic say when it takes.
  const snapGeometry = (g: DragGeometry): DragGeometry => {
    const targetsX = [cv.w / 2, ...slots.map((sl) => sl.x + sl.w / 2)];
    const targetsY = [cv.h / 2, ...slots.map((sl) => sl.y + sl.h / 2)];
    let x = g.x;
    let y = g.y;
    let gv: number | null = null;
    let gh: number | null = null;
    for (const t of targetsX) {
      if (Math.abs(x + g.w / 2 - t) < SNAP_UNITS) {
        x = t - g.w / 2;
        gv = t;
        break;
      }
    }
    for (const t of targetsY) {
      if (Math.abs(y + g.h / 2 - t) < SNAP_UNITS) {
        y = t - g.h / 2;
        gh = t;
        break;
      }
    }
    setGuidesIfChanged({ v: gv, h: gh });
    if (gv !== null || gh !== null) buzz(`snap-${gv}-${gh}`);
    else hapticRef.current = "";
    if (gv === null && gh === null) return g;
    return { ...g, x, y };
  };

  const newSession = (el: AnyElement, geometry: DragGeometry, origin: { x: number; y: number }) =>
    new DragSession(
      el.id,
      geometry,
      { clientX: origin.x, clientY: origin.y },
      displayScaleRef.current,
      placeGhost(el, geometry) ?? document.createElement("div"),
      () => {
        paintGhost();
        showGhost();
      }
    );

  const photoSlotOf = (targets: ReturnType<typeof buildHitTargets>, id: string) =>
    targets.filter((t) => t.kind === "photo").findIndex((t) => t.id === id);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas || pointersRef.current.size >= 2) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be gone.
    }

    // A second finger turns a drag into a pinch (or starts one on the
    // selected element).
    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const el = inputsRef.current.elements.find((x) => x.id === activeIdRef.current);
      const prev = gestureRef.current;
      if (prev && prev.kind !== "photo") prev.session.cancel();
      if (!isMovable(el)) {
        gestureRef.current = null;
        resetGhost();
        return;
      }
      const geometry = prev && prev.kind !== "photo" && prev.session.moved ? prev.session.geometry : geometryOf(el);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      gestureRef.current = {
        kind: "pinch",
        session: newSession(el, geometry, mid),
        pivot: mid,
        r0: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
        a0: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
      };
      if (prev && prev.kind !== "photo" && prev.session.moved) {
        paintGhost();
        showGhost();
      }
      return;
    }

    // First finger: what is under it?
    const scale = displayScaleRef.current;
    const pt = toCanvas(e.clientX, e.clientY);
    const { elements: current } = inputsRef.current;
    const targets = buildHitTargets(current, slots, cv.w, cv.h);
    // The selected element is what a finger that starts here acts on, so a
    // tap followed by a drag from the same place moves what was just picked.
    // Only a touch that ends as a tap steps to the next thing underneath.
    const id = hitTest(pt.x, pt.y, targets, scale, selectedIdRef.current);
    const last = lastTapRef.current;
    const next =
      last && Math.hypot(pt.x - last.x, pt.y - last.y) * scale < SAME_TAP_CSS
        ? hitTest(pt.x, pt.y, targets, scale, selectedIdRef.current, last.id)
        : null;
    activeIdRef.current = id;
    lastTapRef.current = null;
    tapRef.current = id ? { id, next: next !== id ? next : null, x: pt.x, y: pt.y } : null;
    callbacksRef.current.onSelect(id);
    if (!id) return;
    buzz("select");
    const slot = photoSlotOf(targets, id);
    if (slot >= 0) {
      gestureRef.current = { kind: "photo", from: slot };
      return;
    }
    const el = current.find((x) => x.id === id);
    if (!isMovable(el)) return;
    gestureRef.current = {
      kind: "drag",
      session: newSession(el, geometryOf(el), { x: e.clientX, y: e.clientY }),
      pivot: { x: 0, y: 0 },
      r0: 0,
      a0: 0,
    };
  };

  // A handle was pressed: the corners resize and turn, the top one turns.
  const onHandleDown = (kind: "corner" | "rotate") => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas || pointersRef.current.size > 0) return;
    const el = inputsRef.current.elements.find((x) => x.id === selectedIdRef.current);
    if (!isMovable(el)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be gone.
    }
    const scale = displayScaleRef.current;
    const geometry = geometryOf(el);
    const rect = canvas.getBoundingClientRect();
    const pivot = {
      x: rect.left + (geometry.x + geometry.w / 2) * scale,
      y: rect.top + (geometry.y + geometry.h / 2) * scale,
    };
    gestureRef.current = {
      kind,
      session: newSession(el, geometry, { x: e.clientX, y: e.clientY }),
      pivot,
      r0: Math.max(1, Math.hypot(e.clientX - pivot.x, e.clientY - pivot.y)),
      a0: Math.atan2(e.clientY - pivot.y, e.clientX - pivot.x),
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    if (!g) return;

    if (g.kind === "photo") {
      // A photo dragged onto another slot swaps the two.
      const pt = toCanvas(e.clientX, e.clientY);
      let best = -1;
      let bestD = Infinity;
      slots.forEach((sl, i) => {
        if (i === g.from) return;
        const d = Math.hypot(pt.x - (sl.x + sl.w / 2), pt.y - (sl.y + sl.h / 2));
        if (d < Math.max(sl.w, sl.h) * 0.6 && d < bestD) {
          best = i;
          bestD = d;
        }
      });
      const next = best >= 0 ? best : null;
      if (next !== swapTargetRef.current) {
        swapTargetRef.current = next;
        setSwapTarget(next);
        if (next !== null) buzz(`swap-${next}`);
        else hapticRef.current = "";
      }
      return;
    }

    if (g.kind === "pinch") {
      const pts = [...pointersRef.current.values()].slice(0, 2);
      if (pts.length < 2) return;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      g.session.transform({
        dx: mid.x - g.pivot.x,
        dy: mid.y - g.pivot.y,
        scale: dist / g.r0,
        rot: wrapDegrees(((angle - g.a0) * 180) / Math.PI),
      });
      return;
    }

    if (pointersRef.current.size !== 1) return;
    if (g.kind === "drag") {
      g.session.move(e.clientX, e.clientY, snapGeometry);
      return;
    }

    // Around the element's centre: the distance scales, the angle turns.
    const r = Math.hypot(e.clientX - g.pivot.x, e.clientY - g.pivot.y);
    const a = Math.atan2(e.clientY - g.pivot.y, e.clientX - g.pivot.x);
    let rot = wrapDegrees(((a - g.a0) * 180) / Math.PI);
    if (e.shiftKey) rot = Math.round(rot / 15) * 15;
    if (g.kind === "rotate") {
      g.session.transform({ dx: 0, dy: 0, scale: 1, rot });
      return;
    }
    const start = g.session.start;
    const minScale = Math.max(16 / start.w, 16 / start.h);
    const scale = Math.min(10, Math.max(minScale, r / g.r0));
    g.session.transform({ dx: 0, dy: 0, scale, rot });
  };

  // A touch that ended without moving: a second tap on the same spot picks
  // the next thing underneath, and this tap becomes the one to compare with.
  const settleTap = () => {
    const tap = tapRef.current;
    if (!tap) return;
    const id = tap.next ?? tap.id;
    if (id !== tap.id) {
      callbacksRef.current.onSelect(id);
      buzz("select");
    }
    lastTapRef.current = { id, x: tap.x, y: tap.y };
  };

  const endGesture = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    pointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;
    if (!g) {
      if (!cancelled) settleTap();
      return;
    }
    // One gesture at a time: a finger still down does not continue it.
    pointersRef.current.clear();
    gestureRef.current = null;
    setGuidesIfChanged({ v: null, h: null });
    hapticRef.current = "";

    if (g.kind === "photo") {
      const target = swapTargetRef.current;
      swapTargetRef.current = null;
      setSwapTarget(null);
      if (!cancelled) settleTap();
      if (!cancelled && target !== null && target !== g.from) callbacksRef.current.onSwapPhotos(g.from, target);
      return;
    }
    if (cancelled) {
      g.session.cancel();
      resetGhost();
      return;
    }
    const commit = g.session.end();
    if (!commit) {
      resetGhost();
      settleTap();
      return;
    }
    // The only store write of the gesture. The overlay stays where it is
    // until the strip is drawn with the element there.
    callbacksRef.current.onTransform(commit.id, {
      x: commit.x,
      y: commit.y,
      w: commit.w,
      h: commit.h,
      rotation: commit.rotation,
    });
  };

  // --- Selection overlay -------------------------------------------------------
  // Where the selected thing is, in CSS px of the strip.
  let frame: {
    left: number; top: number; width: number; height: number; rotation: number; locked: boolean;
    handleOut: number; toolsSide: "top" | "bottom";
  } | null = null;
  let bands: Array<{ left: number; top: number; width: number; height: number }> = [];
  if (selectedId) {
    const el = elements.find((x) => x.id === selectedId) ?? null;
    // A frill is outlined on the bands it paints; it is not dragged.
    if (el?.type === "frill") {
      bands = frillBands(el.edge ?? "sides", cv.w, cv.h).map((b) => ({
        left: b.x * s,
        top: b.y * s,
        width: b.w * s,
        height: b.h * s,
      }));
    } else {
      const slotId = /^photo-(\d+)$/.exec(selectedId);
      const photo = el?.type === "photo-slot" ? (el as PhotoSlotElement) : null;
      const slotIndex = photo ? photo.photoIndex : slotId ? parseInt(slotId[1], 10) - 1 : -1;
      const box =
        photo || slotId
          ? slots[slotIndex] ?? null
          : el
            ? boxOf(el, cv.w, cv.h)
            : null;
      if (box) {
        const w = Math.max(box.w * s, MIN_FRAME_CSS);
        const h = Math.max(box.h * s, MIN_FRAME_CSS);
        const top = (box.y + box.h / 2) * s - h / 2;
        const handleOut = handleOutset(w, h);
        frame = {
          left: (box.x + box.w / 2) * s - w / 2,
          top,
          width: w,
          height: h,
          rotation: photo?.rotation ?? el?.rotation ?? 0,
          locked: el?.locked === true || !!photo || !el,
          handleOut,
          // Near the top of the strip the pair would sit under the page
          // header, where a finger cannot reach it: it goes below instead.
          toolsSide: top < TOOLS_ROOM_CSS + handleOut ? "bottom" : "top",
        };
      }
    }
  }
  const selectedElement = selectedId ? elements.find((x) => x.id === selectedId) ?? null : null;
  // A frill is selected on its bands, without a frame; its pair still shows.
  const showHandles = (frame !== null || bands.length > 0) && frame?.locked !== true && selectedElement?.locked !== true;

  return (
    <div ref={containerRef} className="no-touch-scroll relative flex h-full w-full items-center justify-center">
      {showCounter && (
        <div className="absolute left-2 top-2 z-10 rounded-md bg-ink/80 px-2 py-1 text-xs text-cream" aria-live="off">
          Strip draws: {renderCount}
        </div>
      )}
      <div className="relative" style={{ width: cssSize.w, height: cssSize.h }}>
        <canvas
          ref={canvasRef}
          className="block touch-none select-none rounded-lg shadow-paper"
          style={{ width: cssSize.w, height: cssSize.h, background: template.background.base }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endGesture(e, false)}
          onPointerCancel={(e) => endGesture(e, true)}
        />
        {/* The safe margin: a DOM overlay, so selecting never redraws the strip. */}
        {selectedId !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute border border-dashed border-rose-deep/60"
            style={{
              left: SAFE_MARGIN_PX * s,
              top: SAFE_MARGIN_PX * s,
              width: (cv.w - SAFE_MARGIN_PX * 2) * s,
              height: (cv.h - SAFE_MARGIN_PX * 2) * s,
            }}
          />
        )}
        {guides.v !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 top-0 w-px bg-blue"
            style={{ left: guides.v * s, opacity: 0.7 }}
          />
        )}
        {guides.h !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 h-px bg-blue"
            style={{ top: guides.h * s, opacity: 0.7 }}
          />
        )}
        {swapTarget !== null && slots[swapTarget] && (
          <div
            aria-hidden
            className="pointer-events-none absolute border-2 border-dashed border-blue"
            style={{
              left: slots[swapTarget].x * s,
              top: slots[swapTarget].y * s,
              width: slots[swapTarget].w * s,
              height: slots[swapTarget].h * s,
            }}
          />
        )}
        {bands.map((b, i) => (
          <div key={i} aria-hidden className="studio-band" style={b} />
        ))}
        {/* A frill has no frame and is not dragged; its delete and duplicate
            pair sits inside the strip, on the first of its bands. */}
        {bands.length > 0 && showHandles && selectedElement !== null && (
          <div
            className="studio-frill-tools"
            style={{ left: bands[0].left, top: bands[0].top, width: bands[0].width, height: bands[0].height }}
          >
            <FrameBody
              interactive
              handles={false}
              showTools
              toolsSide="inside"
              onDelete={() => selectedId && callbacksRef.current.onDelete(selectedId)}
              onDuplicate={() => selectedId && callbacksRef.current.onDuplicate(selectedId)}
            />
          </div>
        )}
        {frame && (
          <div
            ref={frameRef}
            className="studio-frame-wrap"
            style={
              {
                left: frame.left,
                top: frame.top,
                width: frame.width,
                height: frame.height,
                "--handle-out": `${frame.handleOut}px`,
              } as React.CSSProperties
            }
          >
            <div className="studio-frame" style={{ transform: `rotate(${frame.rotation}deg)` }}>
              <FrameBody
                interactive
                showTools={showHandles && selectedElement !== null}
                toolsSide={frame.toolsSide}
                onHandleDown={onHandleDown}
                onDelete={() => selectedId && callbacksRef.current.onDelete(selectedId)}
                onDuplicate={() => selectedId && callbacksRef.current.onDuplicate(selectedId)}
              />
            </div>
          </div>
        )}
        {/* The overlay that moves while a finger is down (see dragSession). */}
        <div ref={ghostRef} className="studio-ghost" aria-hidden>
          <div ref={ghostInnerRef} className="studio-frame">
            <canvas ref={ghostCanvasRef} className="studio-frame-canvas" />
            <FrameBody interactive={false} showTools toolsSide={frame?.toolsSide ?? "top"} />
          </div>
        </div>
      </div>
    </div>
  );
}

// The frame around the selected element and its handles. Corner handles
// resize and turn; the top one turns; the pair beside the frame deletes and
// duplicates. Every handle is 28 px wide with a 44 px hit area.
function FrameBody({
  interactive,
  showTools,
  handles = true,
  toolsSide = "top",
  onHandleDown,
  onDelete,
  onDuplicate,
}: {
  interactive: boolean;
  showTools: boolean;
  /** The five handles; off for a frill, which is not resized or dragged. */
  handles?: boolean;
  /** Where the delete and duplicate pair sits: above, below near the top, or inside the strip. */
  toolsSide?: "top" | "bottom" | "inside";
  onHandleDown?: (kind: "corner" | "rotate") => (e: React.PointerEvent<HTMLButtonElement>) => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
}) {
  const corners = ["tl", "tr", "bl", "br"] as const;
  return (
    <>
      {showTools && (
        <>
          {handles &&
            corners.map((corner) => (
              <button
                key={corner}
                type="button"
                className="studio-handle"
                data-corner={corner}
                aria-label={`Resize or rotate`}
                tabIndex={-1}
                onPointerDown={onHandleDown?.("corner")}
              >
                <span className="studio-handle-dot" />
              </button>
            ))}
          {handles && (
            <button
              type="button"
              className="studio-handle"
              data-corner="rotate"
              aria-label="Rotate"
              tabIndex={-1}
              onPointerDown={onHandleDown?.("rotate")}
            >
              <span className="studio-handle-dot studio-handle-dot-icon">
                <RotateCw size={16} strokeWidth={2.25} aria-hidden />
              </span>
            </button>
          )}
          <div className="studio-tools" data-side={toolsSide}>
            <button
              type="button"
              className="studio-tool"
              aria-label="Delete"
              tabIndex={interactive ? 0 : -1}
              onClick={interactive ? onDelete : undefined}
            >
              <X size={18} strokeWidth={2.25} aria-hidden />
            </button>
            <button
              type="button"
              className="studio-tool"
              aria-label="Duplicate"
              tabIndex={interactive ? 0 : -1}
              onClick={interactive ? onDuplicate : undefined}
            >
              <CopyPlus size={18} strokeWidth={2.25} aria-hidden />
            </button>
          </div>
        </>
      )}
    </>
  );
}
