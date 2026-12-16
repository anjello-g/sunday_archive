// Sunday Archive — drag without redrawing the strip.
//
// Before, every pointermove wrote the new position to the store, which
// re-rendered the whole strip (photos, looks, shadows, grain) and re-ran the
// asset preload — the main battery and heat cost while editing. Now, while a
// finger is down, only the selection overlay moves, through a CSS transform
// the compositor applies on the GPU. The store is written once, on release,
// as one undo step. A movement under SLOP_CSS is a tap: nothing is written.

export interface DragGeometry {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export interface DragCommit extends DragGeometry {
  id: string;
}

/** CSS px of movement before a touch counts as a drag rather than a tap. */
export const SLOP_CSS = 6;

/** How the overlay is moved, relative to where the element started. */
export interface GhostTransform {
  dx: number; // CSS px
  dy: number;
  scale: number; // 1 = unchanged
  rot: number; // degrees, relative to the start
}

export class DragSession {
  private raf = 0;
  private pending: GhostTransform | null = null;
  private slopPassed = false;
  private shown: DragGeometry;

  constructor(
    readonly id: string,
    readonly start: DragGeometry,
    private readonly origin: { clientX: number; clientY: number },
    /** CSS px per canvas unit. */
    readonly displayScale: number,
    /** The overlay box that stands in for the element while it moves. Its
     * transform is written here, so it must not carry one of its own. */
    private readonly ghost: HTMLElement,
    /** Called once, the first time the touch counts as a drag. */
    private readonly onDragStart?: () => void
  ) {
    this.shown = start;
  }

  /** One finger: the element follows the finger. `snap` may pull the
   * candidate onto a guide. Returns false while the touch is still a tap. */
  move(clientX: number, clientY: number, snap?: (candidate: DragGeometry) => DragGeometry): boolean {
    const dx = clientX - this.origin.clientX;
    const dy = clientY - this.origin.clientY;
    if (!this.passSlop(dx, dy, 1, 0)) return false;
    const candidate = this.geometryFor({ dx, dy, scale: 1, rot: 0 });
    this.show(snap ? snap(candidate) : candidate);
    return true;
  }

  /** A handle, or two fingers: turn and scale around the centre, and (for
   * two fingers) follow their midpoint. Returns false while it is still a tap. */
  transform(t: GhostTransform): boolean {
    if (!this.passSlop(t.dx, t.dy, t.scale, t.rot)) return false;
    this.show(this.geometryFor(t));
    return true;
  }

  /** Whether the touch has become a drag. */
  get moved(): boolean {
    return this.slopPassed;
  }

  /** Where the element is shown now. */
  get geometry(): DragGeometry {
    return this.shown;
  }

  /** The geometry to commit, or null when the touch was only a tap. The
   * overlay stays where it is: the caller puts it back once the strip has
   * been redrawn with the element in its new place, so it never jumps. */
  end(): DragCommit | null {
    this.stop(false);
    if (!this.slopPassed) return null;
    return { id: this.id, ...this.shown };
  }

  /** Drop the gesture (the system took the pointer over): nothing is written. */
  cancel(): void {
    this.stop(true);
  }

  private passSlop(dx: number, dy: number, scale: number, rot: number): boolean {
    if (this.slopPassed) return true;
    if (Math.hypot(dx, dy) < SLOP_CSS && scale === 1 && rot === 0) return false;
    this.slopPassed = true;
    this.onDragStart?.();
    return true;
  }

  private geometryFor(t: GhostTransform): DragGeometry {
    const w = this.start.w * t.scale;
    const h = this.start.h * t.scale;
    return {
      x: this.start.x + t.dx / this.displayScale - (w - this.start.w) / 2,
      y: this.start.y + t.dy / this.displayScale - (h - this.start.h) / 2,
      w,
      h,
      rotation: this.start.rotation + t.rot,
    };
  }

  private show(geometry: DragGeometry) {
    this.shown = geometry;
    const pending: GhostTransform = {
      dx: (geometry.x - this.start.x + (geometry.w - this.start.w) / 2) * this.displayScale,
      dy: (geometry.y - this.start.y + (geometry.h - this.start.h) / 2) * this.displayScale,
      scale: this.start.w > 0 ? geometry.w / this.start.w : 1,
      rot: geometry.rotation - this.start.rotation,
    };
    this.pending = pending;
    // At most one overlay update per frame.
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      const p = this.pending;
      if (!p) return;
      this.ghost.style.transform = `translate3d(${p.dx}px, ${p.dy}px, 0) rotate(${p.rot}deg) scale(${p.scale})`;
    });
  }

  private stop(clear: boolean) {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.pending = null;
    if (clear) this.ghost.style.transform = "";
  }
}
