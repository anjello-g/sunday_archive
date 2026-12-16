"use client";

import { useRef } from "react";
import { newElementId } from "@/lib/editor/document";
import type { ImageElement } from "@/types";

interface UploadsPanelProps {
  onAddImage: (el: ImageElement) => void;
}

const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];
const MAX_LONG_EDGE = 2048;

export function UploadsPanel({ onAddImage }: UploadsPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const onFile = async (file: File) => {
    if (!ACCEPTED.includes(file.type)) {
      alert("Only PNG, JPEG or WebP uploads are accepted. SVG is rejected for safety.");
      return;
    }
    // Downscale large uploads to ~2048 px on the long edge.
    const img = await loadImg(URL.createObjectURL(file));
    const longEdge = Math.max(img.naturalWidth, img.naturalHeight);
    let src = img.src;
    if (longEdge > MAX_LONG_EDGE) {
      const ratio = MAX_LONG_EDGE / longEdge;
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * ratio);
      c.height = Math.round(img.naturalHeight * ratio);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        src = c.toDataURL("image/jpeg", 0.92);
      }
    }
    onAddImage({
      id: newElementId("image"),
      type: "image",
      src,
      x: 60,
      y: 200,
      width: 200,
      height: 200,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  return (
    <div>
      <p className="text-xs text-ink-soft mb-3">Upload PNG, JPEG or WebP. SVG is rejected.</p>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          if (inputRef.current) inputRef.current.value = "";
        }}
      />
      <button type="button" className="btn-secondary w-full" onClick={() => inputRef.current?.click()}>
        Choose file
      </button>
    </div>
  );
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image decode failed"));
    img.src = src;
  });
}
