// Sunday Archive — Laptop sync (types shared by the sync modules).

export type SyncFormat = "png" | "gif";
export type SyncState = "pending" | "uploading" | "done" | "failed";

export type SyncErrorCode =
  | "unreachable" // network error, timeout, wrong address, certificate not trusted
  | "auth" // wrong or missing access key
  | "too_large"
  | "rejected" // not a PNG/GIF, bad name, bad parameters
  | "disk_full"
  | "hash_mismatch" // bytes changed in transit
  | "write_error"
  | "unknown";

/** One finished file, ready to send. */
export interface SyncCandidate {
  /** Stable key: `${exportId}:${format}:${first 12 hex of sha256}`. */
  id: string;
  exportId: string;
  format: SyncFormat;
  /** Suggested stem, e.g. "Sunday-0042". The receiver sanitises it. */
  stem: string;
  blob: Blob;
  bytes: number;
  sha256: string;
  width: number;
  height: number;
  /** PNG only, when the file carries a pHYs chunk. */
  dpi?: number;
}

/** What is kept in IndexedDB. The blob is dropped once the receiver confirms. */
export interface SyncRecord extends Omit<SyncCandidate, "blob"> {
  blob: Blob | null;
  state: SyncState;
  attempts: number;
  errorCode?: SyncErrorCode;
  errorMessage?: string;
  savedAs?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SyncConfig {
  /** Origin only, e.g. https://192.168.1.20:8765 */
  baseUrl: string;
  key: string;
}

export type Connection = "not_configured" | "testing" | "connected" | "disconnected";

export class SyncError extends Error {
  code: SyncErrorCode;
  constructor(code: SyncErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export const ERROR_TEXT: Record<SyncErrorCode, string> = {
  unreachable: "Can't reach the laptop. Same Wi-Fi? Receiver running? Certificate trusted?",
  auth: "The access key was refused. Check the key in Settings.",
  too_large: "The laptop refused the file: too large.",
  rejected: "The laptop refused the file.",
  disk_full: "The laptop is out of disk space.",
  hash_mismatch: "The file changed in transit. It will be sent again.",
  write_error: "The laptop could not save the file.",
  unknown: "Something went wrong while sending.",
};
