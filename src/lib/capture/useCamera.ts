"use client";

// Sunday Archive — iPad camera hook (Phase 3).
// Handles permission, device enumeration, lifecycle, and cleanup.

import { useCallback, useEffect, useRef, useState } from "react";
import { bakeFilter } from "./filters";
import { bindCameraToVisibility, cameraSettings, hasImageCapture, logCameraSettings, previewConstraints, takeStill } from "./lowPowerCamera";
import type { BoothFilter } from "@/lib/storage/prefs";

export type CameraStatus = "idle" | "asking" | "granted" | "denied" | "unavailable" | "busy";

export interface CameraDevice {
  deviceId: string;
  label: string;
  facingMode: "user" | "environment" | "unknown";
}

export interface UseCameraOptions {
  facingMode?: "user" | "environment";
  mirror?: boolean;
}

// One camera grant per visit. Safari on iPhone and iPad asks again every time
// getUserMedia runs after the previous stream was stopped — even seconds
// after Allow — so leaving the booth and coming back meant a new prompt each
// time. The stream is therefore kept at module level and shared by every
// visit to the booth: re-entering re-attaches it without asking. A hidden
// page still stops it at once (the light goes off), and it is released a few
// minutes after the last visit so the camera is not held forever.
let sharedStream: MediaStream | null = null;
let sharedDeviceId: string | undefined;
let sharedTimer: ReturnType<typeof setTimeout> | null = null;
const SHARED_IDLE_MS = 3 * 60 * 1000;

/** The shared stream, when its video track is still live. */
function sharedLive(): MediaStream | null {
  if (sharedStream && sharedStream.getVideoTracks().some((t) => t.readyState === "live")) return sharedStream;
  return null;
}

function stopShared() {
  if (sharedTimer) {
    clearTimeout(sharedTimer);
    sharedTimer = null;
  }
  sharedStream?.getTracks().forEach((t) => t.stop());
  sharedStream = null;
  sharedDeviceId = undefined;
}

/** After the last visit leaves, give the camera back if nobody returns. */
function armSharedRelease() {
  if (sharedTimer) clearTimeout(sharedTimer);
  sharedTimer = setTimeout(() => {
    sharedTimer = null;
    stopShared();
  }, SHARED_IDLE_MS);
}

// The live preview is 1280x720 at 24 fps (see lowPowerCamera.ts): a quarter
// of the pixels and a fifth fewer frames per second than 1080p at 30. The
// still is taken separately, at full size where the camera allows it.
export function useCamera(opts: UseCameraOptions = {}) {
  const {
    facingMode = "user",
    mirror = true,
  } = opts;
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  // What the camera really gives (width, height, frameRate), for the console
  // line and for anyone checking the 720p/24 target on a phone.
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const streamRef = useRef<MediaStream | null>(null);
  // The camera is wanted (it was started and not stopped): a return to the
  // page restarts it. Hidden, the tracks are stopped without clearing this.
  const wantedRef = useRef(false);
  // The camera last started, so the restart after a hide uses the same one.
  const deviceIdRef = useRef<string | undefined>(undefined);
  // Counts starts. A stream that arrives for a start that has been replaced
  // by a newer one (a quick double tap, React's double effect run in
  // development) is stopped at once instead of running unattended.
  const startSeqRef = useRef(0);

  // Stop the camera at once (the page was hidden, a different camera is
  // wanted): the shared stream is this stream, so it stops with it. The wish
  // to have the camera stays as it is.
  const halt = useCallback(() => {
    stopShared();
    streamRef.current = null;
    setStream(null);
  }, []);

  // Leaving the booth: the video element goes, the stream stays warm at app
  // level so returning needs no new permission. It is released a few minutes
  // later if nobody comes back.
  const stop = useCallback(() => {
    wantedRef.current = false;
    streamRef.current = null;
    setStream(null);
    armSharedRelease();
  }, []);

  const enumerate = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams: CameraDevice[] = list
        .filter((d) => d.kind === "videoinput")
        .map((d, i) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${i + 1}`,
          facingMode: /back|rear|environment/i.test(d.label)
            ? ("environment" as const)
            : ("unknown" as const),
        }));
      setDevices(cams);
      return cams;
    } catch {
      return [];
    }
  }, []);

  const start = useCallback(
    async (deviceId?: string) => {
      const seq = ++startSeqRef.current;
      setError(null);
      wantedRef.current = true;
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unavailable");
        return;
      }
      // A camera that is already running (this visit asked before) is
      // re-attached as it is: asking again would show the permission prompt
      // on iPhone and iPad a second time.
      const shared = sharedLive();
      if (shared && document.visibilityState === "visible" && (!deviceId || deviceId === sharedDeviceId)) {
        if (sharedTimer) {
          clearTimeout(sharedTimer);
          sharedTimer = null;
        }
        const track = shared.getVideoTracks()[0];
        streamRef.current = shared;
        setStream(shared);
        setStatus("granted");
        setActiveDeviceId(sharedDeviceId);
        deviceIdRef.current = sharedDeviceId;
        setSettings(cameraSettings(track));
        logCameraSettings(track);
        await enumerate();
        return;
      }
      setStatus("asking");
      // The previous camera (shared or this hook's) must be let go first:
      // holding two is what makes the next one busy on a phone.
      stopShared();
      streamRef.current = null;
      setStream(null);
      try {
        const video = previewConstraints(deviceId ? undefined : facingMode);
        const constraints: MediaStreamConstraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: video.width, height: video.height, frameRate: video.frameRate }
            : video,
          audio: false,
        };
        const s = await navigator.mediaDevices.getUserMedia(constraints);
        // The camera must not run unattended: the page was hidden while the
        // prompt was open, the camera was stopped, or a newer start replaced
        // this one. It is still wanted in the first case, so the return
        // restarts it.
        if (seq !== startSeqRef.current || !wantedRef.current || document.visibilityState === "hidden") {
          s.getTracks().forEach((t) => t.stop());
          if (seq === startSeqRef.current) setStatus((s) => (s === "asking" ? "idle" : s));
          return;
        }
        streamRef.current = s;
        setStream(s);
        setStatus("granted");
        const track = s.getVideoTracks()[0];
        const id = cameraSettings(track).deviceId;
        // The one grant of this visit: kept warm for the next booth visit.
        sharedStream = s;
        sharedDeviceId = id as string | undefined;
        setActiveDeviceId(sharedDeviceId);
        // Remembered in a ref too, so the camera restarts on the same device
        // after the page was hidden, without reading state during render.
        deviceIdRef.current = sharedDeviceId;
        setSettings(cameraSettings(track));
        logCameraSettings(track);
        // Now permission is granted — labels are populated.
        await enumerate();
      } catch (e: any) {
        if (e?.name === "NotAllowedError" || e?.name === "SecurityError") {
          setStatus("denied");
          setError("Camera permission denied. Enable it in iPad Settings → Safari → Camera.");
        } else if (e?.name === "NotFoundError" || e?.name === "OverconstrainedError") {
          setStatus("unavailable");
          setError("No camera found on this device.");
        } else if (e?.name === "NotReadableError") {
          setStatus("busy");
          setError("The camera is in use by another app. Close it and try again.");
        } else {
          setStatus("denied");
          setError(e?.message || "Unable to access the camera.");
        }
      }
    },
    [facingMode, enumerate]
  );

  const switchCamera = useCallback(async () => {
    if (devices.length < 2) return;
    const idx = devices.findIndex((d) => d.deviceId === activeDeviceId);
    const next = devices[(idx + 1) % devices.length];
    await start(next.deviceId);
  }, [devices, activeDeviceId, start]);

  // The camera light goes off the moment the page is hidden (another app, the
  // lock screen, the page being closed) and comes back on return. Only a
  // camera that was started is restarted; a refusal is not asked again.
  const pause = useCallback(() => {
    halt();
    setStatus((s) => (s === "granted" || s === "asking" ? "idle" : s));
  }, [halt]);
  const resume = useCallback(() => {
    if (wantedRef.current && !streamRef.current && status !== "denied" && status !== "unavailable" && status !== "busy") {
      void start(deviceIdRef.current);
    }
  }, [start, status]);
  useEffect(() => bindCameraToVisibility(pause, resume), [pause, resume]);

  // Cleanup on unmount.
  useEffect(() => stop, [stop]);

  return {
    status,
    stream,
    devices,
    activeDeviceId,
    error,
    settings,
    mirror,
    canTakeStill: hasImageCapture(),
    start,
    stop,
    switchCamera,
    enumerate,
  };
}

export interface ShotOptions {
  mirror?: boolean;
  filter?: BoothFilter;
  ratio?: number;
}

/** The largest ratio rectangle inside a w x h frame, centred. */
function cropFor(w: number, h: number, ratio: number) {
  let sw = w;
  let sh = Math.round(w / ratio);
  if (sh > h) {
    sh = h;
    sw = Math.round(h * ratio);
  }
  return { sx: Math.round((w - sw) / 2), sy: Math.round((h - sh) / 2), sw, sh };
}

// Crop to the strip's cut ratio, mirror, bake the look, and keep the frame
// sharp but bounded (1600x1200 is plenty for 4x6).
async function encodeShot(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, outW: number, outH: number, crop: ReturnType<typeof cropFor>) => void,
  opts: ShotOptions
): Promise<Blob> {
  const ratio = opts.ratio ?? 4 / 3;
  const crop = cropFor(w, h, ratio);
  const outW = Math.min(crop.sw, 1600);
  const outH = Math.round((outW * crop.sh) / crop.sw);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  if (opts.mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  draw(ctx, outW, outH, crop);
  if (opts.filter && opts.filter !== "none") bakeFilter(ctx, opts.filter);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      0.92
    );
  });
}

// Capture a single frame from a video element to a JPEG Blob at quality 0.92.
// The frame is cropped to the strip's cut ratio (centred — 4/3 by default,
// 3/4 for portrait, 1 for square) before it is saved, so what the booth window
// shows is exactly what lands on the strip. Optional mirroring (front
// camera) and booth look (Warm / B&W / Film) are baked in.
export async function captureFrame(video: HTMLVideoElement, opts: ShotOptions = {}): Promise<Blob> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) throw new Error("Video not ready");
  return encodeShot(vw, vh, (ctx, outW, outH, c) => ctx.drawImage(video, c.sx, c.sy, c.sw, c.sh, 0, 0, outW, outH), opts);
}

/** A photo from the camera's still capture, treated like a preview frame. */
async function stillToShot(blob: Blob, opts: ShotOptions): Promise<Blob | null> {
  let source: ImageBitmap | HTMLImageElement | null = null;
  try {
    source = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    try {
      source = await blobToImage(blob);
    } catch {
      return null;
    }
  }
  try {
    const img = source;
    return await encodeShot(img.width, img.height, (ctx, outW, outH, c) => ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, outW, outH), opts);
  } finally {
    if (typeof (source as ImageBitmap).close === "function") (source as ImageBitmap).close();
  }
}

/**
 * The photo for one shot. Where the browser has ImageCapture (Chrome on
 * Android and on computers) it is a full-size photo from the camera, taken
 * next to the 720p preview; elsewhere (Safari on iPhone and iPad) it is a
 * frame of the preview video, which the caller may have raised to a larger
 * size first with `raiseForStill`.
 */
export async function captureShot(video: HTMLVideoElement, track: MediaStreamTrack | undefined, opts: ShotOptions = {}): Promise<Blob> {
  if (track && track.readyState === "live" && hasImageCapture()) {
    const still = await takeStill(track);
    if (still) {
      const shot = await stillToShot(still, opts);
      if (shot) return shot;
    }
  }
  return captureFrame(video, opts);
}

// Decode a Blob into an HTMLImageElement ready to pass to the renderer.
export function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image decode failed"));
    };
    img.src = url;
  });
}
