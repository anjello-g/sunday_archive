"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { TopBar } from "@/components/ui/TopBar";
import { Button } from "@/components/ui/Button";
import { Card, Tape, type TapeColour } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { IconButton } from "@/components/ui/IconButton";
import { BottomSheet } from "@/components/ui/BottomSheet";
import {
  deleteProject,
  duplicateProject,
  listProjects,
  renameProject,
  type SavedProject,
} from "@/lib/storage/projects";
import { loadProjectPhotos } from "@/lib/storage/projectPhotos";
import { usePref, setPref } from "@/lib/storage/prefs";
import { getTemplate } from "@/lib/templates";
import { getCanvasForLayout } from "@/lib/layouts";
import { useSessionStore } from "@/store/session";
import { awaitFonts, awaitImage, loadAssetImage, renderToOffscreen, resolveStripElements } from "@/lib/rendering/renderer";

// Strip Wall (route /projects): a wall of strips on cloud paper. Masonry, every
// strip taped with a small tape piece and tilted up to 3 degrees, sort chips
// on top. A tap opens the strip in Studio. A long press, or the small
// "more" button, opens a bottom sheet: duplicate, rename, delete.

type SortId = "newest" | "oldest" | "name";

const SORTS: Array<{ id: SortId; label: string }> = [
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "name", label: "A to Z" },
];

const TAPES: TapeColour[] = ["blush", "sun", "mist"];
const LONG_PRESS_MS = 500;
const SLOP_PX = 10;

// Strips on a real wall are not level. The tilt and tape colour of a strip come
// from its id, so a strip always hangs the same way whatever the sort order.
function wallDetails(id: string): { rotation: number; tape: TapeColour } {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return { rotation: (hash % 7) - 3, tape: TAPES[hash % TAPES.length] };
}

function formatDate(stamp: number): string {
  return new Date(stamp).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/**
 * Press handlers for a card that opens on a tap and shows a sheet when the
 * finger is held down. Scrolling, or moving more than a few pixels, cancels.
 * A long press is an extra way in: keyboard and mouse users have the card's
 * "more" button, so every action here is reachable without holding anything.
 */
function useLongPress(onLongPress: () => void, onClick: () => void) {
  const timer = useRef<number | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    origin.current = null;
  }, []);

  return useMemo(
    () => ({
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        held.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = window.setTimeout(() => {
          timer.current = null;
          held.current = true;
          onLongPress();
        }, LONG_PRESS_MS);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        if (!origin.current) return;
        if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > SLOP_PX) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
      onClick: () => {
        if (held.current) {
          held.current = false;
          return;
        }
        onClick();
      },
    }),
    [cancel, onLongPress, onClick]
  );
}

/** A strip saved before thumbnails existed: render its picture now. */
function LiveThumb({ project }: { project: SavedProject }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawn, setDrawn] = useState(false);
  const canvas = getCanvasForLayout(project.layoutId, project.shapeId);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const template = getTemplate(project.templateId);
        const photos = await loadProjectPhotos(project);
        // The resolved set (template + saved edits + strip text), so the
        // caption's own characters load in the face that draws them.
        await awaitFonts(resolveStripElements(template, project.elementOverrides));
        const assets = template.elements.flatMap((el) =>
          el.type === "sticker" || el.type === "frill" ? [el.asset] : []
        );
        await Promise.all(assets.map((p) => awaitImage(loadAssetImage(p))));
        if (!alive) return;
        const el = canvasRef.current;
        if (!el) return;
        const off = renderToOffscreen(
          {
            template,
            layoutId: project.layoutId,
            shapeId: project.shapeId,
            photos,
            elementsOverride: project.elementOverrides,
          },
          120 / canvas.w
        );
        el.width = off.width;
        el.height = off.height;
        el.getContext("2d")?.drawImage(off, 0, 0);
        setDrawn(true);
      } catch (err) {
        console.error(`[Projects] Could not draw ${project.id}:`, err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [project, canvas]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`absolute inset-0 h-full w-full ${drawn ? "" : "opacity-0"}`}
    />
  );
}

function WallCard({ project, onOpen, onMore }: { project: SavedProject; onOpen: (p: SavedProject) => void; onMore: (p: SavedProject) => void }) {
  const canvas = getCanvasForLayout(project.layoutId, project.shapeId);
  const { rotation, tape } = wallDetails(project.id);
  const open = useCallback(() => onOpen(project), [onOpen, project]);
  const more = useCallback(() => onMore(project), [onMore, project]);
  const press = useLongPress(more, open);

  return (
    <div className="relative" style={{ "--wall-rotation": `${rotation}deg` } as CSSProperties}>
      <button
        type="button"
        className="wall-item press-and-hold rounded-card"
        aria-label={`Open ${project.name}`}
        onContextMenu={(e) => e.preventDefault()}
        {...press}
      >
        <span className="relative block w-full" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
          {project.thumb ? (
            // The name sits right under the strip, so the picture needs no
            // alt text of its own.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={project.thumb}
              alt=""
              draggable="false"
              className="absolute inset-0 h-full w-full shadow-paper"
            />
          ) : (
            <LiveThumb project={project} />
          )}
        </span>
        <span className="t-stamp mt-3 block text-center text-ink-soft">{project.name}</span>
      </button>
      <Tape colour={tape} className="h-4 w-[3.5rem]" />
      <IconButton
        icon={MoreHorizontal}
        label={`Duplicate, rename or delete ${project.name}`}
        variant="paper"
        className="absolute right-1 top-1 z-10"
        onClick={more}
      />
    </div>
  );
}

/** The bottom sheet's actions, for one strip. */
function StripSheet({ project, onChanged }: { project: SavedProject; onChanged: () => void }) {
  const template = getTemplate(project.templateId);
  const [name, setName] = useState(project.name);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const rename = () => void run(() => renameProject(project.id, name.trim()));

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      onChanged();
    } catch (err) {
      console.error("[Projects]", err);
      setError("That did not work. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="t-body text-ink-soft">
        {template.name} · {formatDate(project.updatedAt)}
      </p>

      <label className="flex flex-col gap-2">
        <span className="t-label">Name on the wall</span>
        <span className="flex gap-2">
          <input
            className="field min-w-0 flex-1"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && name.trim() && name.trim() !== project.name) rename();
            }}
          />
          <Button
            variant="secondary"
            className="shrink-0"
            disabled={busy || !name.trim() || name.trim() === project.name}
            onClick={rename}
          >
            <Pencil size={18} aria-hidden />
            Rename
          </Button>
        </span>
      </label>

      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => void run(() => duplicateProject(project.id))}
      >
        <Copy size={18} aria-hidden />
        Make a copy
      </Button>

      {confirming ? (
        <div className="flex flex-col gap-3">
          <p className="t-body">Delete this strip and its photos? This cannot be undone.</p>
          <div className="flex flex-wrap gap-3">
            <Button
              className="bg-tomato"
              disabled={busy}
              onClick={() => void run(() => deleteProject(project.id))}
            >
              <Trash2 size={18} aria-hidden />
              Yes, delete it
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </div>
        </div>
      ) : (
        // Tomato text on paper is only 3:1, so the danger colour stays on the icon.
        <Button variant="ghost" className="self-start" disabled={busy} onClick={() => setConfirming(true)}>
          <Trash2 size={18} aria-hidden style={{ color: "var(--c-tomato)" }} />
          Delete this strip
        </Button>
      )}

      {error && (
        <p role="alert" className="t-body text-ink">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [sort, setSort] = useState<SortId>("newest");
  const [sheet, setSheet] = useState<SavedProject | null>(null);
  // The wall can be off (Settings → Strip Wall): what hangs here still opens
  // and can be deleted, but nothing new lands on it.
  const wallOn = usePref("stripWallEnabled", true);

  const setTemplate = useSessionStore((s) => s.setTemplate);
  const setLayout = useSessionStore((s) => s.setLayout);
  const setShape = useSessionStore((s) => s.setShape);
  const setPhotos = useSessionStore((s) => s.setPhotos);
  const setOverrides = useSessionStore((s) => s.setElementOverrides);
  const setProject = useSessionStore((s) => s.setProject);
  const resetSession = useSessionStore((s) => s.resetSession);

  const refresh = useCallback(async () => {
    try {
      setProjects(await listProjects());
    } catch (err) {
      console.error("[Projects] Could not read the wall:", err);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const report = (err: unknown) => console.error("[Projects] Could not read the wall:", err);
    listProjects()
      .then((list) => {
        if (!alive) return;
        setProjects(list);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        report(err);
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(() => {
    const sorted = [...projects];
    if (sort === "newest") sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    else if (sort === "oldest") sorted.sort((a, b) => a.updatedAt - b.updatedAt);
    else sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [projects, sort]);

  const open = useCallback(
    async (p: SavedProject) => {
      try {
        const photos = await loadProjectPhotos(p);
        setTemplate(p.templateId);
        setLayout(p.layoutId);
        setShape(p.shapeId);
        setOverrides(p.elementOverrides);
        setPhotos(photos);
        setProject(p.id, p.name);
        router.push("/studio");
      } catch (err) {
        console.error("[Projects] Could not open the strip:", err);
      }
    },
    [router, setLayout, setOverrides, setPhotos, setProject, setShape, setTemplate]
  );

  const startNew = () => {
    // A new strip must not write over the strip that is open now.
    resetSession();
    router.push("/select");
  };

  const closeSheet = useCallback(() => setSheet(null), []);
  const sheetChanged = useCallback(() => {
    setSheet(null);
    void refresh();
  }, [refresh]);

  return (
    <main className="screen paper-grain min-h-screen-d pb-24">
      <TopBar
        title="Strip Wall"
        label="Your wall"
        backHref="/"
        right={<IconButton icon={Plus} label="New strip" onClick={startNew} />}
      />

      <div className="mx-auto max-w-[1280px]">
        {/* py-1 leaves room for the chips' invisible 44 px hit halo; a
            scrolling row would clip it. */}
        <div
          role="group"
          aria-label="Sort the strips"
          className="mb-6 flex flex-wrap gap-2 px-5 py-1 md:px-9 xl:px-12"
        >
          {SORTS.map((s) => (
            <Chip key={s.id} active={sort === s.id} onClick={() => setSort(s.id)}>
              {s.label}
            </Chip>
          ))}
          <span className="t-stamp self-center whitespace-nowrap text-ink-soft">
            {loaded ? `${projects.length} strip${projects.length === 1 ? "" : "s"}` : "Reading the wall"}
          </span>
        </div>

        {!loaded && <p className="t-body px-5 md:px-9 xl:px-12">Reading the wall…</p>}

        {loaded && !wallOn && (
          <Card tape="mist" className="mx-auto mt-10 max-w-[460px] p-6 text-center" data-testid="wall-off-card">
            <h2 className="t-h2">Strip Wall is off</h2>
            <p className="t-body mt-3 text-ink-soft">
              {projects.length > 0
                ? `New strips are not kept. Your ${projects.length} strip${projects.length === 1 ? "" : "s"} stay${projects.length === 1 ? "s" : ""} until you delete them.`
                : "New strips are not kept."}
            </p>
            <Button
              className="mt-5"
              data-testid="wall-turn-on"
              onClick={() => setPref("stripWallEnabled", true)}
            >
              Turn on
            </Button>
          </Card>
        )}

        {loaded && projects.length === 0 && wallOn && (
          <Card tape="sun" className="mx-auto mt-10 max-w-[460px] p-6 text-center">
            <h2 className="t-h2">Nothing on the wall yet</h2>
            <p className="t-body mt-3 text-ink-soft">
              Shoot a set in the booth. Your strip lands here as soon as you reach the share screen.
            </p>
            <Button className="mt-5" onClick={startNew}>
              <Plus size={20} aria-hidden />
              Start the booth
            </Button>
          </Card>
        )}

        {/* Strips about 170 px wide on every size (phone 2, iPad portrait 4,
            iPad landscape 6, desktop 6), so a four-cut strip stays inside
            one screen height and its name stays above the fold. */}
        <ul className="columns-2 gap-5 px-5 sm:columns-3 md:columns-4 md:px-9 xl:columns-6 xl:px-12 2xl:columns-7">
          {visible.map((p) => (
            <li key={p.id} className="mb-7 break-inside-avoid">
              <WallCard project={p} onOpen={open} onMore={setSheet} />
            </li>
          ))}
        </ul>
      </div>

      <BottomSheet open={sheet !== null} onClose={closeSheet} title={sheet?.name} label="On the wall">
        {sheet && <StripSheet key={sheet.id} project={sheet} onChanged={sheetChanged} />}
      </BottomSheet>
    </main>
  );
}
