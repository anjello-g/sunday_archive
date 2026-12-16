// Sunday Archive — Save to Photos and AirDrop through the system share sheet.
//
// A web page cannot write into the Photos library, and it cannot open AirDrop
// by itself. The share sheet is the one route that reaches both: with an
// image file it offers Save Image (Photos) and the AirDrop row (Quick Share on
// Android). Both buttons share the same file and differ only in their hint.
//
// What makes iOS offer Save Image and AirDrop:
//  1. HTTPS (or localhost). Over http:// or a plain IP, navigator.share is
//     undefined.
//  2. The share is called straight from the tap, with the File already made.
//  3. Only { files } is shared. A title or text next to the file changes
//     which targets iOS offers.
//  4. PNG or JPEG. A PDF gets "Save to Files" in the sheet, not Save Image.

export type ShareOutcome = "shared" | "cancelled" | "unsupported" | "failed";

export interface ShareSupport {
  secure: boolean;
  hasShare: boolean;
  canShareFile: boolean;
  /** Why sharing is off, in words, or null when it is on. */
  reason: string | null;
}

export function checkShareSupport(file?: File): ShareSupport {
  const secure = typeof window !== "undefined" && window.isSecureContext;
  const hasShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function";
  let canShareFile = false;
  if (hasShare && file) {
    try {
      canShareFile = navigator.canShare({ files: [file] });
    } catch {
      canShareFile = false;
    }
  }
  let reason: string | null = null;
  if (!secure) {
    reason = "Open the https:// link (not http:// or an IP address) to use the share sheet.";
  } else if (!hasShare) {
    reason = "This browser has no share sheet. Use Safari or Chrome, or the press-and-hold option.";
  } else if (file && !canShareFile) {
    reason = "This file type can't be shared here. Switch to PNG or JPEG.";
  }
  return { secure, hasShare, canShareFile, reason };
}

/** Shares the file and nothing else. Never add a title or text. */
export async function shareImageFile(file: File): Promise<ShareOutcome> {
  if (!checkShareSupport(file).canShareFile) return "unsupported";
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (name === "AbortError") return "cancelled"; // the sheet was closed
    return "failed"; // for example NotAllowedError when the tap's moment had passed
  }
}

export interface FileCache<A> {
  /** Drops the file; a run still in flight finishes but its result is dropped. */
  invalidate: () => void;
  /** Starts the render for these settings if none is running for them. */
  warm: (args: A) => Promise<File>;
  /** The finished file for a tap, or null while it is still being made. */
  peek: () => File | null;
}

/**
 * Keeps the export File ready outside the tap. iOS only opens the share
 * sheet within a short moment after the tap, so the file can't be rendered
 * inside it. `prepare` receives `stale`: once a newer settings change has
 * invalidated the run, it can stop before the expensive step.
 */
export function createFileCache<A>(prepare: (stale: () => boolean, args: A) => Promise<File>): FileCache<A> {
  let run = 0;
  let pending: Promise<File> | null = null;
  let ready: File | null = null;
  return {
    invalidate() {
      run += 1;
      pending = null;
      ready = null;
    },
    warm(args) {
      if (pending) return pending;
      const myRun = run;
      const p = prepare(() => run !== myRun, args).then((file) => {
        if (run === myRun) ready = file;
        return file;
      });
      // A failed render is not cached: the next warm() tries again.
      p.catch(() => {
        if (pending === p) pending = null;
      });
      pending = p;
      return p;
    },
    peek() {
      return ready;
    },
  };
}

/** iPhone, iPad (also when it reports itself as a Mac) and iPod touch. */
export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
}

export function isAndroid(): boolean {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}
