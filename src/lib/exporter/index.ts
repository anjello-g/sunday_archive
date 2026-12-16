// Sunday Archive — export pipeline (Phase 6).
// Produces PNG, JPEG and PDF at exact 300 dpi sizes.
// Reuses the single renderer so preview and export match.

import { renderToOffscreen } from "@/lib/rendering/renderer";
import { getCanvasForLayout, PRINT_SHEET } from "@/lib/layouts";
import type { RenderOptions } from "@/lib/rendering/renderer";
import type { LayoutId } from "@/types";

export type ExportFormat = "png" | "jpeg" | "pdf";

export interface ExportOptions {
  format: ExportFormat;
  scale?: 1 | 2; // 1x or 2x sharpness (Phase 6 iPad note: stay under 16.7M px).
  background?: boolean; // include background overlays?
}

const MAX_IOS_CANVAS_PIXELS = 16_000_000;

function assertSafePixelCount(w: number, h: number) {
  if (w * h > MAX_IOS_CANVAS_PIXELS) {
    throw new Error(
      `Export canvas ${w}x${h}=${w * h} px exceeds the iOS Safari limit (~16.7M). Reduce scale.`
    );
  }
}

export async function renderExportBlob(
  options: RenderOptions,
  exportOpts: ExportOptions
): Promise<Blob> {
  const scale = exportOpts.scale ?? 1;
  const canvas = renderToOffscreen(options, scale);
  assertSafePixelCount(canvas.width, canvas.height);
  const mime = exportOpts.format === "png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      mime,
      exportOpts.format === "jpeg" ? 0.92 : undefined
    );
  });
  // Release canvas memory eagerly.
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

export async function renderExportFile(
  options: RenderOptions,
  exportOpts: ExportOptions,
  filename: string,
  // Set when the format or size changed while this run was waiting: the
  // render is dropped instead of finishing a file nobody will use.
  stale: () => boolean = () => false
): Promise<File> {
  if (exportOpts.format === "pdf") {
    const bytes = await renderExportPDF(options, exportOpts.scale ?? 1, stale);
    // Copy into a fresh ArrayBuffer so File sees an ArrayBuffer, not a
    // possibly-SharedArrayBuffer-backed Uint8Array (TS lib mismatch).
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    return new File([buf], filename, { type: "application/pdf" });
  }
  if (stale()) throw new DOMException("Export settings changed", "AbortError");
  const blob = await renderExportBlob(options, exportOpts);
  return new File([blob], filename, { type: blob.type });
}

// PDF at exact 4 x 6 in (288 x 432 pt). For strips, we use 2 x 6 in (144 x 432 pt).
export async function renderExportPDF(options: RenderOptions, scale: 1 | 2 = 1, stale: () => boolean = () => false): Promise<Uint8Array> {
  const pdfModule = await import("pdf-lib");
  if (stale()) throw new DOMException("Export settings changed", "AbortError");
  const { PDFDocument } = pdfModule;
  const canvasDef = getCanvasForLayout(options.layoutId, options.shapeId);

  // Render the strip image first. The canvas is a 1200 x 3600 bitmap at 2x:
  // it is released as soon as it is encoded, not left for the garbage
  // collector on a phone with little memory to spare.
  const canvas = renderToOffscreen(options, scale);
  assertSafePixelCount(canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b!) : reject(new Error("toBlob failed"))),
      "image/png"
    );
  });
  canvas.width = 0;
  canvas.height = 0;
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const pdf = await PDFDocument.create();
  // 1 inch = 72 pt. 4x6 = 288x432 pt; 2x6 = 144x432 pt.
  // Determine page size from the canvas dimensions (canvasDef.w / 300 * 72).
  const pageW = (canvasDef.w / 300) * 72;
  const pageH = (canvasDef.h / 300) * 72;
  const page = pdf.addPage([pageW, pageH]);
  const pngImage = await pdf.embedPng(bytes);
  page.drawImage(pngImage, { x: 0, y: 0, width: pageW, height: pageH });
  return await pdf.save();
}

// 2-up print sheet: two identical strips on a 4 x 6 sheet, optional cut line.
export async function renderPrintSheet(
  options: RenderOptions,
  opts: { cutLine?: boolean; scale?: 1 | 2 } = {}
): Promise<Blob> {
  const scale = opts.scale ?? 1;
  const sheet = PRINT_SHEET;
  const canvas = document.createElement("canvas");
  canvas.width = sheet.sheet.w * scale;
  canvas.height = sheet.sheet.h * scale;
  assertSafePixelCount(canvas.width, canvas.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Render one strip then stamp it twice. Each half of the sheet is a 2x6
  // window: a strip in any shape or layout is fitted inside (contain, centred)
  // so a portrait or square strip never runs off the sheet.
  const stripCanvas = renderToOffscreen(options, scale);
  const halfW = 600 * scale;
  const halfH = 1800 * scale;
  const fit = Math.min(halfW / stripCanvas.width, halfH / stripCanvas.height);
  const drawW = Math.round(stripCanvas.width * fit);
  const drawH = Math.round(stripCanvas.height * fit);
  const place = sheet.place;
  for (const p of place) {
    const px = p.x * scale;
    const py = p.y * scale;
    ctx.drawImage(
      stripCanvas,
      px + Math.round((halfW - drawW) / 2),
      py + Math.round((halfH - drawH) / 2),
      drawW,
      drawH
    );
  }
  if (opts.cutLine) {
    ctx.strokeStyle = "rgba(140,74,92,0.55)";
    ctx.lineWidth = 1 * scale;
    ctx.setLineDash([6 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.moveTo(sheet.cutLine.x * scale, 0);
    ctx.lineTo(sheet.cutLine.x * scale, canvas.height);
    ctx.stroke();
  }
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => {
      // Both canvases have done their job once the sheet is encoded.
      stripCanvas.width = 0;
      stripCanvas.height = 0;
      canvas.width = 0;
      canvas.height = 0;
      if (b) resolve(b);
      else reject(new Error("toBlob failed"));
    }, "image/png")
  );
}

// Open a download link: the "Save as file" route. On iPhone and iPad a
// download lands in the Files app, not in Photos.
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

// Suggested file name: Sunday-YYYY-MM-DD (the date the strip was made).
export function suggestFilename(_layoutId: LayoutId, format: ExportFormat): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const ext = format === "pdf" ? "pdf" : format === "png" ? "png" : "jpg";
  return `Sunday-${yyyy}-${mm}-${dd}.${ext}`;
}
