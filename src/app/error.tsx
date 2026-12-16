"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Non-sensitive diagnostics only.
    console.error("Sunday Archive error:", error.message);
  }, [error]);

  return (
    <main className="min-h-screen-d flex items-center justify-center px-6">
      <section className="text-center max-w-md">
        <h1 className="text-2xl font-semibold text-ink" style={{ fontFamily: "var(--font-display)" }}>
          Something went wrong.
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          {error.message || "An unexpected error occurred."}
        </p>
        <p className="mt-2 text-xs text-ink-soft">
          Your photos are still safe on this device.
        </p>
        <div className="mt-6 flex gap-2 justify-center">
          <Button onClick={reset}>Try again</Button>
          <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(error.message).catch(() => {})}>
            Copy error
          </Button>
        </div>
      </section>
    </main>
  );
}
