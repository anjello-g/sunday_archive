"use client";

// Sunday Archive — Export page: what happened to the laptop copy.
// Hidden when Laptop sync is off. Never blocks Share, Save or Print.

import { Laptop } from "lucide-react";
import { progressOf } from "@/lib/localSync/queue";
import { ERROR_TEXT, type SyncRecord } from "@/lib/localSync/types";
import type { LocalSync } from "@/lib/localSync/useLocalSync";

function line(r: SyncRecord): string {
  if (r.state === "done") return `Saved as ${r.savedAs}`;
  if (r.state === "uploading") return `Sending… ${Math.round(progressOf(r.id) * 100)}%`;
  if (r.errorCode) return ERROR_TEXT[r.errorCode];
  return "Waiting for the laptop";
}

export function LocalSyncStatus({ sync }: { sync: LocalSync }) {
  if (!sync.enabled) return null;
  const failed = sync.records.some((r) => r.state === "failed");
  return (
    <div className="card flex flex-col items-start gap-2 p-4" data-testid="local-sync">
      <h2 className="t-label flex items-center gap-2">
        <Laptop size={16} aria-hidden /> Laptop
      </h2>
      {sync.records.length === 0 && (
        <p className="t-stamp text-ink-soft" role="status">
          {sync.connection === "disconnected" ? ERROR_TEXT.unreachable : "Getting the files ready…"}
        </p>
      )}
      <ul className="flex w-full flex-col gap-1">
        {sync.records.map((r) => (
          <li key={r.id} className="t-stamp break-all text-ink-soft" role="status">
            <span className="font-semibold uppercase">{r.format}</span> · {line(r)}
          </li>
        ))}
      </ul>
      {failed && (
        <button type="button" className="btn-ghost" onClick={sync.retry}>
          Try again
        </button>
      )}
    </div>
  );
}
