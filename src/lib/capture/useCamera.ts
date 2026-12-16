"use client";

// Sunday Archive — iPad camera hook (Phase 3).
// Handles permission, device enumeration, lifecycle, and cleanup.

import { useCallback, useEffect, useRef, useState } from "react";
import { bakeFilter } from "./filters";
import type { BoothFilter } from "@/lib/storage/prefs";

export type CameraStatus = "idle" | "asking" | "granted" | "denied" | "unavailable" | "busy";

export interface CameraDevice {
  deviceId: string;
  label: string;
  facingMode: "user" | "environment" | "unknown";
}

export interface UseCameraOptions {
  facingMode?: "user" | "environment";
  idealWidth?: number;
  idealHeight?: number;
  mirror?: boolean;
}

export function useCamera(opts: UseCameraOptions = {}) {
  const {
    facingMode = "user",
    // Ask for 1920x1080 so a 4:3 crop (1440x1080) stays sharp on a 4x6 print.
    idealWidth = 1920,
    idealHeight = 1080,
    mirror = true,
  } = opts;
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    const s = streamRef.current;
    if (s) {
      s.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStream(null);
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
      setStatus("asking");
      setError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unavailable");
        return;
      }
      // Stop any prior stream first.
      stop();
      try {
        const constraints: MediaStreamConstraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: idealWidth }, height: { ideal: idealHeight } }
            : { facingMode, width: { ideal: idealWidth }, height: { ideal: idealHeight } },
          audio: false,
        };
        const s = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = s;
        setStream(s);
        setStatus("granted");
        const track = s.getVideoTracks()[0];
        setActiveDeviceId(track?.getSettings().deviceId);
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
    [facingMode, idealWidth, idealHeight, stop, enumerate]
  );

  const switchCamera = useCallback(async () => {
    if (devices.length < 2) return;
    const idx = devices.findIndex((d) => d.deviceId === activeDeviceId);
    const next = devices[(idx + 1) % devices.length];
    await start(next.deviceId);
  }, [devices, activeDeviceId, start]);

  // Recover on visibility return (Phase 3 iPad note).
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && status === "granted" && !streamRef.current) {
        start(activeDeviceId);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [status, activeDeviceId, start]);

  // Cleanup on unmount.
  useEffect(() => stop, [stop]);

  return {
    status,
    stream,
    devices,
    activeDeviceId,
    error,
    mirror,
    start,
    stop,
    switchCamera,
    enumerate,
  };
}

// Capture a single frame from a video element to a JPEG Blob at quality 0.92.
// The frame is cropped to the strip's cut ratio (centred — 4/3 by default,
// 3/4 for portrait, 1 for square) before it is saved, so what the booth window
// shows is exactly what lands on the strip. Optional mirroring (front
// camera) and booth look (Warm / B&W / Film) are baked in.
export async function captureFrame(
  video: HTMLVideoElement,
  opts: { mirror?: boolean; filter?: BoothFilter; ratio?: number } = {}
): Promise<Blob> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) throw new Error("Video not ready");
  const ratio = opts.ratio ?? 4 / 3;
  // The largest ratio rectangle inside the camera frame, centred.
  let sw = vw;
  let sh = Math.round(vw / ratio);
  if (sh > vh) {
    sh = vh;
    sw = Math.round(vh * ratio);
  }
  const sx = Math.round((vw - sw) / 2);
  const sy = Math.round((vh - sh) / 2);
  // Keep the saved frame sharp but bounded (1600x1200 is plenty for 4x6).
  const outW = Math.min(sw, 1600);
  const outH = Math.round((outW * sh) / sw);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  if (opts.mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
  if (opts.filter && opts.filter !== "none") bakeFilter(ctx, opts.filter);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      0.92
    );
  });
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
