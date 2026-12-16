"use client";

// Pick v2 (mockup 05): the contact sheet on paper, the target strip on the
// right. Tap a shot to place it; tap a filled slot to clear it. New: a star on
// every shot to mark a favourite, an "Auto-pick best" that fills the strip with
// favourites first and the sharpest of the rest, drag a filled slot to reorder,
// and a ↻ on a slot to retake just that photo. Long-press a slot to zoom it.

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Camera, Check, RotateCcw, Sparkles, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { TopBar } from "@/components/ui/TopBar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { SlotStrip } from "@/components/capture/SlotStrip";
import { flyThumb } from "@/lib/capture/flyThumb";
import { sharpnessScore } from "@/lib/capture/sharpness";
import { getGridForLayout, getShapeRatio } from "@/lib/layouts";
import { useRequiredCuts, useSessionStore } from "@/store/session";
import { useDraftAutosave } from "@/lib/session/draft";
import { unlockPrintAudio } from "@/lib/exporter/printSound";

export default function PickPage() {
  const router = useRouter();
  const cuts = useRequiredCuts();
  const layoutId = useSessionStore((s) => s.layoutId);
  const shapeId = useSessionStore((s) => s.shapeId);
  const shots = useSessionStore((s) => s.shots);
  const selection = useSessionStore((s) => s.selection);
  const favourites = useSessionStore((s) => s.favourites);
  const setSelection = useSessionStore((s) => s.setSelection);
  const setPhotos = useSessionStore((s) => s.setPhotos);
  const toggleFavourite = useSessionStore((s) => s.toggleFavourite);
  const setRetakeSlot = useSessionStore((s) => s.setRetakeSlot);
  useDraftAutosave();

  const [autoPicking, setAutoPicking] = useState(false);
  // Long-press zoom: the shot index, or null.
  const [zoom, setZoom] = useState<number | null>(null);

  // One shot index per slot, -1 when empty, sized to the layout's cut count.
  const sel = Array.from({ length: cuts }, (_, i) => selection[i] ?? -1);
  const placed = new Set(sel.filter((v) => v >= 0));
  const filled = sel.filter((v) => v >= 0).length;
  const full = filled === cuts;

  const place = (shotIndex: number, fromEl?: HTMLElement | null) => {
    if (placed.has(shotIndex) || full) return;
    const slotIndex = sel.indexOf(-1);
    // The shot drops from the contact sheet into its slot, then fills it.
    const slotEl = document.querySelector(
      `[aria-label^="Strip slots"] [data-slot-index="${slotIndex}"]`
    ) as HTMLElement | undefined;
    void flyThumb(fromEl ?? null, slotEl ?? null, shots[shotIndex].img?.src ?? "").then(() => {
      // Read the live store: fast taps must queue into successive slots, not
      // race on this render's snapshot.
      const store = useSessionStore.getState();
      const current = Array.from({ length: cuts }, (_, i) => store.selection[i] ?? -1);
      if (current.includes(shotIndex) || !current.includes(-1)) return;
      const next = [...current];
      next[current.indexOf(-1)] = shotIndex;
      store.setSelection(next);
    });
  };

  const clearSlot = (slot: number) => {
    const next = [...sel];
    next[slot] = -1;
    setSelection(next);
  };

  // Drag a filled slot onto another: swap the two shots (a slot may be empty).
  const reorder = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= cuts || to >= cuts) return;
    if (sel[from] < 0) return;
    const next = [...sel];
    const moved = next[from];
    next[from] = next[to];
    next[to] = moved;
    setSelection(next);
  };

  // Auto-pick: favourites first, then the sharpest of the rest.
  const autoPick = async () => {
    if (autoPicking || shots.length === 0) return;
    setAutoPicking(true);
    try {
      const scores = await Promise.all(
        shots.map((s) => (s.img ? sharpnessScore(s.img) : Promise.resolve(0)))
      );
      const favs = favourites.filter((i) => i >= 0 && i < shots.length);
      const rest = shots
        .map((_, i) => i)
        .filter((i) => !favs.includes(i))
        .sort((a, b) => scores[b] - scores[a]);
      const order = [...favs, ...rest].slice(0, cuts);
      setSelection(Array.from({ length: cuts }, (_, i) => order[i] ?? -1));
    } finally {
      setAutoPicking(false);
    }
  };

  // Retake the shot in a slot: the booth replaces that shot in place.
  const retakeSlotShot = (slot: number) => {
    const shotIndex = sel[slot];
    if (shotIndex < 0) return;
    setRetakeSlot(shotIndex, "pick");
    router.push("/capture");
  };

  const confirm = () => {
    if (!full) return;
    // The print machine on Export may chirp: Safari only allows audio started
    // by a tap, so unlock it here, on the way in.
    unlockPrintAudio();
    setPhotos(sel.map((i) => shots[i]));
    router.push("/studio");
  };

  if (shots.length === 0) {
    return (
      <main className="screen paper-grain grid place-items-center px-6">
        <div className="flex max-w-sm flex-col items-center gap-4 text-center">
          <Camera size={48} aria-hidden />
          <p className="t-h2">No shots yet</p>
          <p className="t-body text-ink-soft">Take a set of shots in the booth first.</p>
          <Button onClick={() => router.push("/capture")}>To the booth</Button>
        </div>
      </main>
    );
  }

  const zoomShot = zoom !== null ? shots[zoom] : null;
  const zoomSlot = zoom !== null ? sel.indexOf(zoom) : -1;
  // The target strip is the SELECTED layout — its own grid and the shape's cut
  // ratio — instead of a one-size long strip.
  const grid = getGridForLayout(layoutId);
  const shapeRatio = getShapeRatio(shapeId);

  return (
    <main className="screen paper-grain pb-28">
      <TopBar
        title="Pick"
        label={`${shots.length} shots · ${cuts} needed`}
        backHref="/capture"
        right={
          <>
            <Button
              variant="secondary"
              className="hidden md:inline-flex"
              onClick={() => void autoPick()}
              disabled={autoPicking || shots.length === 0}
            >
              <Sparkles size={16} aria-hidden /> Auto-pick best {cuts}
            </Button>
            <IconButton
              icon={Sparkles}
              label={`Auto-pick best ${cuts}`}
              className="md:hidden"
              onClick={() => void autoPick()}
              disabled={autoPicking || shots.length === 0}
            />
          </>
        }
      />

      {shots.length < cuts && (
        <div
          role="status"
          className="card mx-auto mb-5 flex max-w-[560px] flex-wrap items-center justify-between gap-3 border-2 border-ink p-4"
        >
          <p className="t-label flex items-center gap-2">
            <AlertTriangle size={16} aria-hidden /> This layout needs {cuts} shots — you have {shots.length}.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              // The booth auto-advances when its target is reached, so raise
              // the target to this layout's cut count before going back.
              useSessionStore.getState().setShootCount(Math.max(cuts, shots.length));
              router.push("/capture");
            }}
          >
            Take more shots
          </Button>
        </div>
      )}

      <div className="sa-grid gap-y-6">
        <section aria-label="Contact sheet" className="col-span-4 min-w-0 md:col-span-8 xl:col-span-8">
          <ul className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-3 md:grid-cols-4">
            {shots.map((shot, i) => {
              const slot = sel.indexOf(i);
              const fav = favourites.includes(i);
              return (
                <li
                  key={shot.img?.src ?? i}
                  className="anim-rise"
                  style={{ "--rise-delay": `${Math.min(i * 45, 360)}ms` } as CSSProperties}
                >
                  <div
                    className={`relative overflow-hidden rounded-input border-2 transition ${
                      slot >= 0 ? "border-blue" : "border-ink/15 hover:border-ink/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => place(i, e.currentTarget)}
                      aria-pressed={slot >= 0}
                      aria-label={`Shot ${i + 1}${slot >= 0 ? `, placed in slot ${slot + 1}` : ""}`}
                      className="block w-full"
                    >
                      {/* The thumb keeps the shape's cut ratio, like the strip's slots. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={shot.img?.src}
                        alt=""
                        className="w-full object-cover"
                        style={{ aspectRatio: String(shapeRatio) }}
                        loading="lazy"
                      />
                    </button>
                    {slot >= 0 && (
                      <span className="t-stamp absolute left-2 top-2 grid h-7 w-7 place-items-center rounded-full border-2 border-ink bg-blue text-paper">
                        {slot + 1}
                      </span>
                    )}
                    <button
                      type="button"
                      className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full border-2 border-ink shadow-sticker transition-transform active:scale-90 ${
                        fav ? "bg-sun" : "bg-paper"
                      }`}
                      aria-pressed={fav}
                      aria-label={fav ? `Remove favourite from shot ${i + 1}` : `Favourite shot ${i + 1}`}
                      onClick={() => toggleFavourite(i)}
                    >
                      <Star
                        key={fav ? "on" : "off"}
                        size={15}
                        aria-hidden
                        fill="currentColor"
                        className={fav ? "anim-star-pop" : ""}
                      />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="t-stamp mt-3 text-ink-soft">
            ★ favourite · drag a slot to reorder · long-press to zoom &amp; compare
          </p>
        </section>

        {/* Target strip: on the right on wide screens, stuck to the top on a phone. */}
        <section
          aria-label="Target strip"
          className="col-span-4 order-first md:order-none md:col-span-4 xl:col-span-4"
        >
          <div className="sticky top-2 z-20 flex flex-col items-center gap-3">
            <SlotStrip
              slots={sel.map((i) => (i >= 0 ? shots[i] : null))}
              cols={grid.cols}
              aspect={shapeRatio}
              onSlotClick={clearSlot}
              onSlotRetake={retakeSlotShot}
              onReorder={reorder}
              onSlotHold={(slot) => {
                const shotIndex = sel[slot];
                if (shotIndex >= 0) setZoom(shotIndex);
              }}
              className={
                grid.cols > 1
                  ? "w-[216px] md:w-[240px]"
                  : "w-[120px] md:w-[132px]"
              }
            />
            <p className="t-label max-w-[180px] text-center text-ink-soft">
              Tap ↻ on a slot to retake just that photo
            </p>
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/15 bg-paper px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] md:px-9 xl:px-12">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3">
          <p className="t-label text-ink-soft" aria-live="polite">
            {filled} of {cuts} slots filled
          </p>
          <Button onClick={confirm} disabled={!full}>
            <Check size={18} aria-hidden /> Looks good
          </Button>
        </div>
      </div>

      {/* Long-press zoom: one shot, large, with the two things you can do. */}
      <BottomSheet
        open={zoom !== null}
        onClose={() => setZoom(null)}
        title={`Shot ${zoom !== null ? zoom + 1 : ""}`}
        label={zoomSlot >= 0 ? `Placed in slot ${zoomSlot + 1}` : "Not placed yet"}
      >
        {zoomShot?.img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={zoomShot.img.src}
            alt={`Shot ${zoom !== null ? zoom + 1 : ""}, zoomed`}
            className="max-h-[52dvh] w-full rounded-input border-2 border-ink object-contain"
          />
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          {zoom !== null && !placed.has(zoom) && !full && (
            <Button
              onClick={() => {
                place(zoom);
                setZoom(null);
              }}
            >
              Place in next slot
            </Button>
          )}
          {zoom !== null && (
            <Button
              variant="secondary"
              onClick={() => {
                const shotIndex = zoom;
                setZoom(null);
                setRetakeSlot(shotIndex, "pick");
                router.push("/capture");
              }}
            >
              <RotateCcw size={16} aria-hidden /> Retake
            </Button>
          )}
        </div>
      </BottomSheet>
    </main>
  );
}
