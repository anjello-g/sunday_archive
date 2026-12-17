"use client";

// Sunday Archive — Laptop sync state for one export.

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePref } from "@/lib/storage/prefs";
import { normalizeBaseUrl, testConnection } from "./client";
import { drain, enqueue, listForExport, pruneDone, retryFailed, subscribeQueue } from "./queue";
import type { Connection, SyncCandidate, SyncConfig, SyncRecord } from "./types";

export interface LocalSync {
  enabled: boolean;
  connection: Connection;
  records: SyncRecord[];
  retry: () => void;
}

export function useLocalSync(exportId: string | null, candidates: SyncCandidate[] | null): LocalSync {
  const enabled = usePref("localSyncEnabled", false);
  const url = usePref("localSyncUrl", "");
  const key = usePref("localSyncKey", "");
  const cfg = useMemo<SyncConfig | null>(() => {
    const baseUrl = normalizeBaseUrl(url);
    return enabled && baseUrl && key ? { baseUrl, key } : null;
  }, [enabled, url, key]);

  const [records, setRecords] = useState<SyncRecord[]>([]);
  // Starts as "testing": the first state a configured receiver is in.
  const [connection, setConnection] = useState<Connection>("testing");

  const refresh = useCallback(async () => {
    if (exportId) setRecords(await listForExport(exportId));
  }, [exportId]);

  useEffect(() => subscribeQueue(() => void refresh()), [refresh]);

  // Try the laptop, queue this export's files, then send everything pending.
  const run = useCallback(
    async (files: SyncCandidate[] | null) => {
      if (!cfg) return;
      const test = await testConnection(cfg);
      setConnection(test.ok ? "connected" : "disconnected");
      if (files) await enqueue(files);
      await refresh();
      if (test.ok) await drain(cfg);
    },
    [cfg, refresh]
  );

  useEffect(() => {
    // Deferred a tick: run() sets state, and an effect body must not.
    const t = setTimeout(() => void run(candidates), 0);
    return () => clearTimeout(t);
  }, [run, candidates]);

  useEffect(() => {
    void pruneDone();
    const again = () => {
      if (document.visibilityState === "visible") void run(null);
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
    };
  }, [run]);

  const retry = useCallback(() => {
    if (!exportId) return;
    void retryFailed(exportId).then(() => run(null));
  }, [exportId, run]);

  return { enabled, connection: cfg ? connection : "not_configured", records, retry };
}
