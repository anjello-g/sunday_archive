// Sunday Archive — a camera that does not cook the phone.
//
// Before: 1920x1080 at the camera's default 30 fps for as long as the booth
// was open, and the camera kept running after a switch to another app. The
// live preview needs far less than that; only the still needs detail.
//
// Camera quality (fix plan item 2): "standard" keeps the 720p/24 preview and
// raises the track just for a shot; "max" starts the camera at the largest
// size it offers and keeps it there, which also removes the resize that
// restarted the exposure on Safari (fix plan item 1).

export type CameraQuality = "standard" | "max";

/** The live preview: 1280x720 at 24 fps in Standard. In Maximum the preview
 *  asks for the camera's largest size at 30 fps and, where the shape knows
 *  its ratio, for a mode of that aspect — a 4:3 mode keeps more usable
 *  pixels than cropping a 16:9 one. */
export function previewConstraints(
  facingMode: "user" | "environment" | undefined,
  quality: CameraQuality = "standard",
  aspectRatio?: number
): MediaTrackConstraints {
  if (quality === "max") {
    const c: MediaTrackConstraints = {
      facingMode,
      width: { ideal: 4096 },
      height: { ideal: 3072 },
      frameRate: { ideal: 30, max: 30 },
    };
    if (aspectRatio && Number.isFinite(aspectRatio)) {
      (c as MediaTrackConstraintSet).aspectRatio = { ideal: aspectRatio };
    }
    return c;
  }
  return {
    facingMode,
    width: { ideal: 1280, max: 1920 },
    height: { ideal: 720, max: 1080 },
    frameRate: { ideal: 24, max: 30 },
  };
}

type ImageCaptureLike = new (track: MediaStreamTrack) => {
  takePhoto(options?: { imageWidth?: number; imageHeight?: number }): Promise<Blob>;
  getPhotoCapabilities?: () => Promise<{
    imageWidth?: { max?: number; min?: number; step?: number };
    imageHeight?: { max?: number; min?: number; step?: number };
  }>;
};

/** Whether the browser can take a full-size still next to the preview. */
export function hasImageCapture(): boolean {
  return typeof window !== "undefined" && typeof (window as unknown as { ImageCapture?: ImageCaptureLike }).ImageCapture === "function";
}

/**
 * The best still the browser can give: a photo from the camera's own still
 * capture where it exists (Chrome on Android, Chrome on a computer), else
 * null and the caller takes a frame from the preview video. Safari on iPhone
 * and iPad has no ImageCapture, so the frame grab is the usual path there.
 * In Maximum the photo asks for the camera's largest still size.
 */
export async function takeStill(track: MediaStreamTrack, quality: CameraQuality = "standard"): Promise<Blob | null> {
  const IC = (window as unknown as { ImageCapture?: ImageCaptureLike }).ImageCapture;
  if (!IC) return null;
  try {
    const capture = new IC(track);
    if (quality === "max" && typeof capture.getPhotoCapabilities === "function") {
      try {
        const caps = await capture.getPhotoCapabilities();
        const w = caps?.imageWidth?.max;
        const h = caps?.imageHeight?.max;
        if (w && h) {
          const blob = await capture.takePhoto({ imageWidth: w, imageHeight: h });
          if (blob && blob.size > 0) return blob;
        }
      } catch {
        // No photo capabilities on this browser: the plain call below.
      }
    }
    const blob = await new IC(track).takePhoto();
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null; // fall through to the frame grab
  }
}

// Resize once, not every shot (fix plan item 1): raising the camera for every
// take restarted iOS's capture pipeline and its auto exposure — the most
// likely cause of the dark first shot. The track is raised on the first tap
// of a visit and stays up; it goes back to the low-power size when the person
// leaves the booth. In Maximum the stream already runs at its largest size,
// so there is nothing to raise or restore.
let raisedForVisit = false;

/** The low-power preview size, to restore after a visit. */
function previewRestoreConstraints(): MediaTrackConstraintSet {
  const preview = previewConstraints(undefined, "standard");
  return { width: preview.width, height: preview.height, frameRate: preview.frameRate };
}

/**
 * Raise the track to its shot size once per visit (the frame-grab path,
 * Safari). Idempotent: the second call does nothing. Any refusal (a camera
 * that cannot change size) leaves things as they are.
 */
export async function raiseForVisit(track: MediaStreamTrack): Promise<void> {
  if (raisedForVisit) return;
  if (track.getCapabilities && !(track.getCapabilities().width ?? 0)) return;
  try {
    await track.applyConstraints({ width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 24 } });
  } catch {
    // Keep the preview size; the frame is taken from it.
  }
  raisedForVisit = true;
}

/** Back to the low-power preview, when the person leaves the booth. */
export async function restoreAfterVisit(track: MediaStreamTrack | undefined): Promise<void> {
  if (!raisedForVisit || !track || track.readyState !== "live") return;
  raisedForVisit = false;
  try {
    await track.applyConstraints(previewRestoreConstraints());
  } catch {
    // The camera keeps the size it has.
  }
}

/** Forget a raise for a track that is gone (a new visit re-raises anyway). */
export function resetRaisedForVisit(): void {
  raisedForVisit = false;
}

/**
 * Ask for continuous auto exposure where the browser exposes the control
 * (Chrome on Android and computers). Safari ignores it, so this is a bonus.
 */
export async function tryContinuousExposure(track: MediaStreamTrack): Promise<void> {
  try {
    const caps = (track.getCapabilities?.() ?? {}) as { exposureMode?: string[] };
    if (!caps.exposureMode?.includes("continuous")) return;
    await track.applyConstraints({
      advanced: [{ exposureMode: "continuous" } as MediaTrackConstraintSet],
    });
  } catch {
    // Not supported on this browser; the camera keeps its own exposure.
  }
}

/**
 * In Maximum, after the grant, apply the real maximum if the browser gave
 * less than the camera offers (an "ideal" ask is a wish, not a command).
 */
export async function applyRealMax(track: MediaStreamTrack): Promise<void> {
  try {
    const caps = (track.getCapabilities?.() ?? {}) as { width?: { max?: number }; height?: { max?: number } };
    const s = track.getSettings();
    const wantW = caps.width?.max;
    const wantH = caps.height?.max;
    if (!wantW || !wantH) return;
    if ((s.width ?? 0) >= wantW && (s.height ?? 0) >= wantH) return;
    await track.applyConstraints({ width: { ideal: wantW }, height: { ideal: wantH } });
  } catch {
    // The browser gave what it gave; that is what the booth shows.
  }
}

/** Wait for the video to show frames of at least this width, or give up. */
export function waitForVideoWidth(video: HTMLVideoElement, minWidth: number, timeoutMs: number): Promise<void> {
  if (video.videoWidth >= minWidth) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener("resize", check);
      resolve();
    };
    const check = () => {
      if (video.videoWidth >= minWidth) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    video.addEventListener("resize", check);
  });
}

/** Stop the camera whenever the page is hidden; start it again on return. */
export function bindCameraToVisibility(stop: () => void, start: () => void): () => void {
  const onVis = () => (document.visibilityState === "hidden" ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pagehide", stop);
  return () => {
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", stop);
  };
}

/** What the camera actually gives, for the console and the checklist. */
export function cameraSettings(track: MediaStreamTrack | undefined): Record<string, unknown> {
  try {
    return { ...(track?.getSettings() ?? {}) };
  } catch {
    return {};
  }
}

/** `console.info` line with the camera's real size and frame rate. */
export function logCameraSettings(track: MediaStreamTrack | undefined, label = "camera"): void {
  const s = cameraSettings(track);
  console.info(`[Sunday Archive] ${label}: ${s.width ?? "?"}x${s.height ?? "?"} at ${s.frameRate ?? "?"} fps (${s.facingMode ?? "facing unknown"})`);
}
