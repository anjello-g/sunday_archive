// Sunday Archive — a camera that does not cook the phone.
//
// Before: 1920x1080 at the camera's default 30 fps for as long as the booth
// was open, and the camera kept running after a switch to another app. The
// live preview needs far less than that; only the still needs detail.

/** The live preview: 1280x720 at 24 fps. The still is taken separately. */
export function previewConstraints(facingMode: "user" | "environment" | undefined): MediaTrackConstraints {
  return {
    facingMode,
    width: { ideal: 1280, max: 1920 },
    height: { ideal: 720, max: 1080 },
    frameRate: { ideal: 24, max: 30 },
  };
}

type ImageCaptureLike = new (track: MediaStreamTrack) => { takePhoto(): Promise<Blob> };

/** Whether the browser can take a full-size still next to the preview. */
export function hasImageCapture(): boolean {
  return typeof window !== "undefined" && typeof (window as unknown as { ImageCapture?: ImageCaptureLike }).ImageCapture === "function";
}

/**
 * The best still the browser can give: a photo from the camera's own still
 * capture where it exists (Chrome on Android, Chrome on a computer), else
 * null and the caller takes a frame from the preview video. Safari on iPhone
 * and iPad has no ImageCapture, so the frame grab is the usual path there.
 */
export async function takeStill(track: MediaStreamTrack): Promise<Blob | null> {
  const IC = (window as unknown as { ImageCapture?: ImageCaptureLike }).ImageCapture;
  if (!IC) return null;
  try {
    const blob = await new IC(track).takePhoto();
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null; // fall through to the frame grab
  }
}

/**
 * Without ImageCapture the still is a frame of the preview, so the track is
 * asked for its largest size for the shot and returned to the low-power
 * size afterwards. Returns a function that restores the preview. Any
 * refusal (a camera that cannot change size) leaves things as they are.
 */
export async function raiseForStill(track: MediaStreamTrack): Promise<() => Promise<void>> {
  const preview = previewConstraints(undefined);
  const restore = async () => {
    try {
      await track.applyConstraints({ width: preview.width, height: preview.height, frameRate: preview.frameRate });
    } catch {
      // The camera keeps the size it has.
    }
  };
  if (track.getCapabilities && !(track.getCapabilities().width ?? 0)) return restore;
  try {
    await track.applyConstraints({ width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 24 } });
  } catch {
    // Keep the preview size; the frame is taken from it.
  }
  return restore;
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
