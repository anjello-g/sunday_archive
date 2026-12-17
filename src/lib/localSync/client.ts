// Sunday Archive — talks to the Windows receiver (docs/PROTOCOL.md).
// Uploads use XMLHttpRequest because fetch() cannot report upload progress.

import { SyncError, type SyncConfig, type SyncErrorCode, type SyncRecord } from "./types";

const KNOWN: SyncErrorCode[] = ["auth", "too_large", "rejected", "disk_full", "hash_mismatch", "write_error"];

/** Origin of the receiver, or null. https only; http is allowed on loopback for development. */
export function normalizeBaseUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    const loopback = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol === "https:" || (u.protocol === "http:" && loopback)) return u.origin;
    return null;
  } catch {
    return null;
  }
}

export type TestResult = { ok: true; folder: string } | { ok: false; code: SyncErrorCode };

export async function testConnection(cfg: SyncConfig): Promise<TestResult> {
  try {
    const res = await fetch(`${cfg.baseUrl}/v1/health`, {
      headers: { Authorization: `Bearer ${cfg.key}` },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (res.status === 401) return { ok: false, code: "auth" };
    if (!res.ok) return { ok: false, code: "unknown" };
    const body = (await res.json()) as { app?: string; folder?: string };
    if (body.app !== "sunday-archive-receiver") return { ok: false, code: "unknown" };
    return { ok: true, folder: body.folder ?? "" };
  } catch {
    // fetch() reports every network and certificate problem the same way.
    return { ok: false, code: "unreachable" };
  }
}

export interface UploadResult {
  savedAs: string;
  duplicate: boolean;
}

export function uploadRecord(cfg: SyncConfig, rec: SyncRecord, onProgress: (fraction: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    if (!rec.blob) {
      reject(new SyncError("unknown", "The queued file is missing."));
      return;
    }
    const q = new URLSearchParams({ exportId: rec.exportId, format: rec.format, stem: rec.stem });
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${cfg.baseUrl}/v1/upload?${q.toString()}`);
    xhr.timeout = 120_000;
    xhr.setRequestHeader("Authorization", `Bearer ${cfg.key}`);
    xhr.setRequestHeader("X-SHA256", rec.sha256);
    xhr.setRequestHeader("X-File-Id", rec.id);
    xhr.setRequestHeader("Content-Type", rec.format === "png" ? "image/png" : "image/gif");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new SyncError("unreachable", "Network error"));
    xhr.ontimeout = () => reject(new SyncError("unreachable", "Timed out"));
    xhr.onload = () => {
      let body: { savedAs?: string; sha256?: string; duplicate?: boolean; error?: { code?: string; message?: string } } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* keep {} */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.savedAs && body.sha256 === rec.sha256) {
        resolve({ savedAs: body.savedAs, duplicate: Boolean(body.duplicate) });
        return;
      }
      const code = (KNOWN as string[]).includes(body.error?.code ?? "") ? (body.error!.code as SyncErrorCode) : xhr.status === 401 ? "auth" : "unknown";
      reject(new SyncError(code, body.error?.message ?? `HTTP ${xhr.status}`));
    };
    xhr.send(rec.blob);
  });
}
