// Sunday Archive — the sync queue (IndexedDB store "syncQueue").
// A file leaves the queue only after the receiver acknowledges it with the
// same SHA-256. A closed tab or a dropped Wi-Fi leaves it pending, and the
// next visit to Export (or the page coming back online) sends it.

import { idbAll, idbDelete, idbGet, idbPut } from "@/lib/storage/idb";
import { uploadRecord } from "./client";
import { SyncError, type SyncCandidate, type SyncConfig, type SyncRecord } from "./types";

const KEEP_DONE_MS = 7 * 24 * 3600 * 1000;
// One file that cannot reach the laptop must not block the files behind it:
// older exports made while the laptop was offline stay at the front of the
// queue. A drain therefore stops only after several files in a row cannot be
// sent — that means the laptop is really offline, not that one file is stuck.
const UNREACHABLE_BUDGET = 2;
// A drain can wedge when the phone is locked mid-upload: the tab is suspended
// and the request never settles. After this long a new drain may take over.
const DRAIN_STALE_MS = 180_000;
const progress = new Map<string, number>();
const listeners = new Set<() => void>();
let draining = false;
let drainingSince = 0;

export function subscribeQueue(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const emit = () => listeners.forEach((fn) => fn());

export function progressOf(id: string): number {
  return progress.get(id) ?? 0;
}

/** Adds files that are not already queued or done. The same bytes never queue twice. */
export async function enqueue(candidates: SyncCandidate[]): Promise<void> {
  const now = Date.now();
  for (const c of candidates) {
    if (await idbGet<SyncRecord>("syncQueue", c.id)) continue;
    await idbPut<SyncRecord>("syncQueue", { ...c, state: "pending", attempts: 0, createdAt: now, updatedAt: now });
  }
  emit();
}

export async function listForExport(exportId: string): Promise<SyncRecord[]> {
  const all = await idbAll<SyncRecord>("syncQueue");
  return all.filter((r) => r.exportId === exportId).sort((a, b) => a.format.localeCompare(b.format));
}

export async function retryFailed(exportId: string): Promise<void> {
  for (const r of await listForExport(exportId)) {
    if (r.state === "failed") await idbPut<SyncRecord>("syncQueue", { ...r, state: "pending", attempts: 0, errorCode: undefined, errorMessage: undefined, updatedAt: Date.now() });
  }
  emit();
}

export async function pruneDone(): Promise<void> {
  const cutoff = Date.now() - KEEP_DONE_MS;
  for (const r of await idbAll<SyncRecord>("syncQueue")) {
    if (r.state === "done" && r.updatedAt < cutoff) await idbDelete("syncQueue", r.id);
  }
}

/** Sends every pending file, one at a time, oldest first. Stops after several
 *  consecutive unreachable errors (the laptop is offline), not after the first. */
export async function drain(cfg: SyncConfig): Promise<void> {
  if (draining && Date.now() - drainingSince < DRAIN_STALE_MS) return;
  draining = true;
  drainingSince = Date.now();
  let unreachableRun = 0;
  try {
    const todo = (await idbAll<SyncRecord>("syncQueue")).filter((r) => r.state === "pending" || r.state === "uploading").sort((a, b) => a.createdAt - b.createdAt);
    for (const rec of todo) {
      await idbPut<SyncRecord>("syncQueue", { ...rec, state: "uploading", updatedAt: Date.now() });
      progress.set(rec.id, 0);
      emit();
      try {
        const res = await uploadRecord(cfg, rec, (f) => {
          progress.set(rec.id, f);
          emit();
        });
        unreachableRun = 0;
        // Acknowledged: the Blob is no longer needed.
        await idbPut<SyncRecord>("syncQueue", { ...rec, blob: null, state: "done", savedAs: res.savedAs, errorCode: undefined, errorMessage: undefined, attempts: rec.attempts + 1, updatedAt: Date.now() });
        progress.delete(rec.id);
        emit();
      } catch (err) {
        const e = err instanceof SyncError ? err : new SyncError("unknown", String(err));
        const unreachable = e.code === "unreachable";
        // Unreachable keeps the file pending so a later visit resumes it; anything else is a real failure.
        await idbPut<SyncRecord>("syncQueue", { ...rec, state: unreachable ? "pending" : "failed", errorCode: e.code, errorMessage: e.message, attempts: rec.attempts + 1, updatedAt: Date.now() });
        progress.delete(rec.id);
        emit();
        if (unreachable) {
          unreachableRun += 1;
          if (unreachableRun >= UNREACHABLE_BUDGET) break;
        } else {
          unreachableRun = 0;
        }
      }
    }
  } finally {
    draining = false;
  }
}
