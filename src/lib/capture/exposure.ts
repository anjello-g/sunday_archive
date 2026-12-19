// Sunday Archive — exposure watching (fix plan, item 1).
//
// The first shot of a visit was dark: nothing waited for the camera's auto
// exposure to converge after the cold start (and the 720p→1080p resize on
// Safari restarted it). sampleLuma reads the brightness of the preview;
// waitForStable waits until it stops climbing. It is a gate, not an error:
// a genuinely dark room is stable and dark, and dark photos are not
// brightened — the dark-frame guard only catches a shot that is much darker
// than the preview was a moment before.

const SAMPLE_W = 32;
const SAMPLE_H = 24;

let sampleCanvas: HTMLCanvasElement | null = null;

/** Average brightness of the video, 0–255, from a 32×24 sample. Null when the
 *  video is not drawing yet. */
export function sampleLuma(video: HTMLVideoElement): number | null {
  if (video.videoWidth === 0 || video.videoHeight === 0) return null;
  if (!sampleCanvas) {
    sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = SAMPLE_W;
    sampleCanvas.height = SAMPLE_H;
  }
  const ctx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
    const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      // Rec.601 luma, the same weight the bw look uses.
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return sum / (data.length / 4);
  } catch {
    return null;
  }
}

/** Average brightness of an encoded shot, 0–255, at a small sample. */
export async function blobLuma(blob: Blob): Promise<number | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bmp = await createImageBitmap(blob, {
      resizeWidth: SAMPLE_W,
      resizeHeight: SAMPLE_H,
      resizeQuality: "low",
    });
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      bmp.close();
      return null;
    }
    ctx.drawImage(bmp, 0, 0, SAMPLE_W, SAMPLE_H);
    bmp.close();
    const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return sum / (data.length / 4);
  } catch {
    return null;
  }
}

export interface StableOptions {
  /** How many luma levels apart two windows may be to count as stable. */
  window?: number;
  /** Sampling interval. */
  intervalMs?: number;
  /** Stability before this much time has passed does not count (an exposure
   *  climb can pause for a beat). */
  minMs?: number;
  /** Give up after this long, stable or not — the booth never hangs. */
  timeoutMs?: number;
}

/**
 * Wait until the preview's brightness stops moving. Samples arrive every
 * 120 ms; stability is the mean of the last five samples staying within
 * `window` levels (default 3) of the five before it, twice in a row — raw
 * samples alone wobble (a face crossing the frame, sensor noise), but a
 * converging exposure always shows as a moving mean. Minimum 1.2 s, give up
 * at 4 s. Returns false when it gave up — the caller takes the shot anyway;
 * this is not an error state.
 */
export function waitForStable(
  video: HTMLVideoElement,
  opts: StableOptions = {}
): Promise<boolean> {
  const windowLevels = opts.window ?? 3;
  const intervalMs = opts.intervalMs ?? 120;
  const minMs = opts.minMs ?? 1200;
  const timeoutMs = opts.timeoutMs ?? 4000;
  return new Promise((resolve) => {
    const started = Date.now();
    const samples: number[] = [];
    const mean = (from: number, to: number) => {
      let sum = 0;
      for (let i = from; i < to; i += 1) sum += samples[i];
      return sum / (to - from);
    };
    let goodRuns = 0;
    const tick = () => {
      const luma = sampleLuma(video);
      const elapsed = Date.now() - started;
      if (luma != null) {
        samples.push(luma);
        if (samples.length >= 10) {
          const recent = mean(samples.length - 5, samples.length);
          const previous = mean(samples.length - 10, samples.length - 5);
          if (Math.abs(recent - previous) <= windowLevels) goodRuns += 1;
          else goodRuns = 0;
          if (goodRuns >= 2 && elapsed >= minMs) {
            resolve(true);
            return;
          }
        }
      }
      if (elapsed >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}
