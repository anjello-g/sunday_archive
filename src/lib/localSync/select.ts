// Sunday Archive — the canonical files for one export.
// Sync does not read the Export page's toggles. It renders its own best PNG
// (2x, with background) and takes the GIF the page already made, so the laptop
// always gets the same two files whatever format chip is selected.

import { renderExportFile } from "@/lib/exporter";
import type { RenderOptions } from "@/lib/rendering/renderer";
import { addPngDpi, readGifInfo, readPngInfo } from "./png";
import { sha256Hex } from "./hash";
import type { SyncCandidate, SyncFormat } from "./types";

export interface PrepareArgs {
  exportId: string; // the project id
  stem: string; // e.g. Sunday-0042
  options: RenderOptions;
  gif: File | null;
}

export interface PrepareResult {
  candidates: SyncCandidate[];
  /** Formats that could not be made: shown as "not generated", never faked. */
  skipped: SyncFormat[];
}

async function makeCandidate(exportId: string, stem: string, format: SyncFormat, blob: Blob): Promise<SyncCandidate | null> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const info = format === "png" ? readPngInfo(bytes) : readGifInfo(bytes);
  if (!info) return null;
  const sha256 = await sha256Hex(blob);
  return {
    id: `${exportId}:${format}:${sha256.slice(0, 12)}`,
    exportId,
    format,
    stem,
    blob,
    bytes: blob.size,
    sha256,
    width: info.width,
    height: info.height,
    dpi: info.dpi,
  };
}

/** 2x PNG; falls back to 1x when the 16M-pixel iOS canvas cap rejects it. */
async function renderBestPng(options: RenderOptions, name: string): Promise<Blob | null> {
  for (const scale of [2, 1] as const) {
    try {
      const file = await renderExportFile(options, { format: "png", scale, background: true }, name);
      // The exporter's 1x is 300 dpi, so 2x is 600 dpi (the Export chips say so).
      return await addPngDpi(file, 300 * scale);
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") return null;
    }
  }
  return null;
}

export async function prepareSyncFiles(args: PrepareArgs): Promise<PrepareResult> {
  const candidates: SyncCandidate[] = [];
  const skipped: SyncFormat[] = [];

  const png = await renderBestPng(args.options, `${args.stem}.png`);
  const pngCand = png ? await makeCandidate(args.exportId, args.stem, "png", png) : null;
  if (pngCand) candidates.push(pngCand);
  else skipped.push("png");

  const gifCand = args.gif ? await makeCandidate(args.exportId, args.stem, "gif", args.gif) : null;
  if (gifCand) candidates.push(gifCand);
  else skipped.push("gif");

  return { candidates, skipped };
}
