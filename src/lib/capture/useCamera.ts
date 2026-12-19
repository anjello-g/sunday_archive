"use client";

// Sunday Archive — iPad camera hook (Phase 3).
// Handles permission, device enumeration, lifecycle, and cleanup.

import { useCallback, useEffect, useRef, useState } from "react";
import { bakeFilter } from "./filters";
import {
  applyRealMax,
  bindCameraToVisibility,
  cameraSettings,
  hasImageCapture,
  logCameraSettings,
  previewConstraints,
  resetRaisedForVisit,
  restoreAfterVisit,
  takeStill,
  tryContinuousExposure,
  type CameraQuality,
} from "./lowPowerCamera";
import { getPref, type BoothFilter } from "@/lib/storage/prefs";

export type CameraStatus = "idle" | "asking" | "granted" | "denied" | "unavailable" | "busy";

export interface CameraDevice {
  deviceId: string;
  label: string;
  facingMode: "user" | "environment" | "unknown";
}

export interface UseCameraOptions {
  facingMode?: "user" | "environment";
  mirror?: boolean;
  /** Camera quality (fix plan item 2): "max" starts the camera at its
   *  largest size and keeps it there. */
  quality?: CameraQuality;
  /** The shot's aspect ratio (4/3 by default), asked of the camera in Maximum
   *  so a 4:3 mode is preferred over a cropped 16:9 one. */
  aspectRatio?: number;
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
// In Maximum the device runs warmer (fix plan item 2), so the kept-warm
// stream is released sooner.
const SHARED_IDLE_MAX_MS = 60 * 1000;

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
  // The raised-for-visit size belongs to the stream that just ended.
  resetRaisedForVisit();
}

/** After the last visit leaves, give the camera back if nobody returns. */
function armSharedRelease(maxMs: boolean) {
  if (sharedTimer) clearTimeout(sharedTimer);
  sharedTimer = setTimeout(
    () => {
      sharedTimer = null;
      stopShared();
    },
    maxMs ? SHARED_IDLE_MAX_MS : SHARED_IDLE_MS
  );
}

// The live preview is 1280x720 at 24 fps in Standard (see lowPowerCamera.ts).
// In Maximum the whole stream runs at the camera's largest size.
export function useCamera(opts: UseCameraOptions = {}) {
  const { facingMode = "user", mirror = true, quality = "standard", aspectRatio } = opts;
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  // What the camera really gives (width, height, frameRate), for the console
  // line, the "Camera is giving …" line in the booth sheet and for anyone
  // checking the 720p/24 target on a phone.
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
  // The quality the shared stream was started at: a restart after a pref
  // change must not re-attach the old stream at the old size. Written in an
  // effect (not during render) so React never sees a ref change mid-render.
  const qualityRef = useRef(quality);
  useEffect(() => {
    qualityRef.current = quality;
  }, [quality]);
  const aspectRef = useRef(aspectRatio);
  useEffect(() => {
    aspectRef.current = aspectRatio;
  }, [aspectRatio]);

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
  // later if nobody comes back (sooner in Maximum: the device runs warmer).
  const stop = useCallback(() => {
    wantedRef.current = false;
    restoreAfterVisit(streamRef.current?.getVideoTracks()[0]);
    streamRef.current = null;
    setStream(null);
    armSharedRelease(qualityRef.current === "max");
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
      // on iPhone and iPad a second time. A stream started at another quality
      // (the pref changed) is not good enough — it is let go and asked for
      // again at the new size.
      const shared = sharedLive();
      const sharedQuality = (shared?.getVideoTracks()[0] as unknown as { __sundayQuality?: CameraQuality } | undefined)?.__sundayQuality;
      if (
        shared &&
        document.visibilityState === "visible" &&
        (!deviceId || deviceId === sharedDeviceId) &&
        sharedQuality === getPref("cameraQuality", "standard")
      ) {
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
        // The pref is read HERE, not from the hook's state: the booth's mount
        // effect can run before usePref has hydrated, and the very first
        // getUserMedia must already carry the right size.
        const quality = getPref("cameraQuality", "standard");
        const video = previewConstraints(deviceId ? undefined : facingMode, quality, aspectRef.current);
        const constraints: MediaStreamConstraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: video.width, height: video.height, frameRate: video.frameRate, ...(video.aspectRatio != null ? { aspectRatio: video.aspectRatio } : {}) }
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
        if (quality === "max") {
          // The largest size the camera really offers, if "ideal" fell short.
          await applyRealMax(track);
          // Continuous auto exposure where the browser exposes the control.
          await tryContinuousExposure(track);
        }
        // Remember the quality, so a re-attach checks it (see above).
        (track as unknown as { __sundayQuality?: CameraQuality }).__sundayQuality = quality;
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

  /** Restart the camera on the same device — used when a pref (the quality)
   *  changes while the camera is live: the shared stream is let go and asked
   *  for again at the new size. */
  const restart = useCallback(async () => {
    const wasWanted = wantedRef.current;
    const device = deviceIdRef.current;
    stopShared();
    streamRef.current = null;
    setStream(null);
    if (!wasWanted) return;
    await start(device);
  }, [start]);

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
    quality,
    canTakeStill: hasImageCapture(),
    start,
    stop,
    restart,
    switchCamera,
    enumerate,
  };
}

export interface ShotOptions {
  mirror?: boolean;
  filter?: BoothFilter;
  ratio?: number;
  /** Degrees the raw frame must be rotated clockwise to stand upright (a
   *  landscape camera frame on a turned iPad). Applied first, before the
   *  crop, so the shape is computed on the upright size. */
  rotation?: 0 | 90 | 180 | 270;
  /** Centre-crop a landscape frame to a 3:4 portrait window before the shape
   *  crop, so the photo is framed like a phone photo (fix plan item 4). */
  phoneFraming?: boolean;
  /** "max" drops the 1600 px cap and saves JPEG 0.95. */
  quality?: CameraQuality;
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

/** A quarter-turn rotation, normalized. */
export type ScreenRotation = 0 | 90 | 180 | 270;

/**
 * How far the raw camera frame must be rotated clockwise to stand upright on
 * the screen (fix plan item 4). A portrait frame (a phone held upright) is
 * already upright. A landscape frame is left alone in the screen's natural
 * orientation (today's behaviour) and turned by the screen's angle when the
 * screen is turned — the common case of a sideways photo.
 *
 * PROVISIONAL: the on-device pass with the ?debug=1 panel (screen angle,
 * video size, saved size) is what makes this certain; a device that behaves
 * unexpectedly gets the cameraRotation pref as an escape hatch.
 */
export function rotationFor(frameW: number, frameH: number, screenAngle: number): ScreenRotation {
  if (frameH >= frameW) return 0; // a portrait frame arrives upright
  const angle = ((((Math.round(screenAngle / 90) * 90) % 360) + 360) % 360) as ScreenRotation;
  if (angle === 0) return 0; // natural orientation: today's behaviour
  return angle;
}

/** The rotation for this shot: the pref's escape hatch, else derived from the
 *  screen orientation read at the moment of the call (not at page load), so
 *  turning the iPad mid-session never mixes sideways and upright photos. */
export function rotationForShot(
  frameW: number,
  frameH: number,
  pref: "auto" | ScreenRotation
): ScreenRotation {
  if (pref !== "auto") return pref;
  const so = typeof screen !== "undefined" ? screen.orientation : null;
  const angle = so && typeof so.angle === "number" ? so.angle : 0;
  return rotationFor(frameW, frameH, angle);
}

// One raw frame and how to draw a piece of it (a live video or a decoded
// still bitmap). The transforms below compose around this.
interface FrameSource {
  w: number;
  h: number;
  draw: (
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ) => void;
}

function frameSource(
  w: number,
  h: number,
  img: CanvasImageSource
): FrameSource {
  return {
    w,
    h,
    draw: (ctx, sx, sy, sw, sh, dx, dy, dw, dh) => ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh),
  };
}

/** Rotate the whole frame clockwise into an upright canvas. */
function rotated(source: FrameSource, rotation: ScreenRotation): FrameSource {
  if (rotation === 0) return source;
  const up = document.createElement("canvas");
  up.width = rotation % 180 === 90 ? source.h : source.w;
  up.height = rotation % 180 === 90 ? source.w : source.h;
  const ctx = up.getContext("2d");
  if (!ctx) return source;
  ctx.translate(up.width / 2, up.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  source.draw(ctx, 0, 0, source.w, source.h, -source.w / 2, -source.h / 2, source.w, source.h);
  return frameSource(up.width, up.height, up);
}

/** See only a 3:4 portrait window of a landscape frame, centred. */
function phoneWindow(source: FrameSource): FrameSource {
  const winW = Math.round((source.h * 3) / 4);
  const offX = Math.round((source.w - winW) / 2);
  return {
    w: winW,
    h: source.h,
    draw: (ctx, sx, sy, sw, sh, dx, dy, dw, dh) => source.draw(ctx, sx + offX, sy, sw, sh, dx, dy, dw, dh),
  };
}

// The photo pipeline (fix plan items 2 and 4), in order:
//   rotate (upright) → phone-like window (optional) → shape crop → mirror.
// Mirroring before rotating would flip the wrong axis in landscape; the
// mirror is last so a front-camera photo is always mirrored on its vertical
// axis as it stands on screen.
const MAX_QUALITY_JPEG = 0.95;
const STANDARD_JPEG = 0.92;
// In Maximum: the memory cap for one saved photo (a decoded image costs
// about 4 bytes per pixel), comfortably under the ~16 Mpx canvas where iOS
// Safari has been seen to hand out a blank canvas.
const MAX_PIXELS = 12_000_000;

async function encodeShot(source: FrameSource, opts: ShotOptions): Promise<Blob> {
  const ratio = opts.ratio ?? 4 / 3;
  const max = opts.quality === "max";
  let frame = rotated(source, opts.rotation ?? 0);
  if (opts.phoneFraming && frame.w > frame.h) frame = phoneWindow(frame);
  const crop = cropFor(frame.w, frame.h, ratio);
  let outW = max ? crop.sw : Math.min(crop.sw, 1600);
  let outH = Math.round((outW * crop.sh) / crop.sw);
  if (max && outW * outH > MAX_PIXELS) {
    const f = Math.sqrt(MAX_PIXELS / (outW * outH));
    outW = Math.max(1, Math.round(outW * f));
    outH = Math.max(1, Math.round(outH * f));
  }

  const toBlob = (scale: number): Promise<Blob | null> => {
    const w = Math.max(1, Math.round(outW * scale));
    const h = Math.max(1, Math.round(outH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return Promise.resolve(null);
    if (opts.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    frame.draw(ctx, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
    if (opts.filter && opts.filter !== "none") bakeFilter(ctx, opts.filter);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", max ? MAX_QUALITY_JPEG : STANDARD_JPEG));
  };

  let blob = await toBlob(1);
  // iOS Safari has been seen to return an empty blob from a very large
  // canvas (the blank-shot risk of Maximum): one retry at a smaller size.
  if ((!blob || blob.size === 0) && max && outW * outH > 4_000_000) {
    blob = await toBlob(0.7);
  }
  if (!blob) throw new Error("toBlob failed");
  return blob;
}

// Capture a single frame from a video element to a JPEG Blob.
// The frame is cropped to the strip's cut ratio (centred — 4/3 by default,
// 3/4 for portrait, 1 for square) before it is saved, so what the booth window
// shows is exactly what lands on the strip. Optional rotation (a turned
// iPad), phone-like framing, mirroring (front camera) and booth look
// (Warm / B&W / Film) are baked in.
export async function captureFrame(video: HTMLVideoElement, opts: ShotOptions = {}): Promise<Blob> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) throw new Error("Video not ready");
  return encodeShot(frameSource(vw, vh, video), opts);
}

/** A photo from the camera's still capture, treated like a preview frame.
 *  Stills carry their own orientation (imageOrientation "from-image"), so no
 *  extra rotation is applied on this path. */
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
    return await encodeShot(frameSource(img.width, img.height, img), opts);
  } finally {
    if (typeof (source as ImageBitmap).close === "function") (source as ImageBitmap).close();
  }
}

/**
 * The photo for one shot. Where the browser has ImageCapture (Chrome on
 * Android and on computers) it is a full-size photo from the camera, taken
 * next to the preview; elsewhere (Safari on iPhone and iPad) it is a frame
 * of the preview video, which the caller raises once for the visit and may
 * rotate for a turned screen.
 */
export async function captureShot(video: HTMLVideoElement, track: MediaStreamTrack | undefined, opts: ShotOptions = {}): Promise<Blob> {
  if (track && track.readyState === "live" && hasImageCapture()) {
    const still = await takeStill(track, opts.quality);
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

// Dev-only: the raw pipeline, so the checks can feed a canvas stream through
// the real code path with a stubbed orientation.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__sundayCapture = { rotationFor, captureFrame };
}
