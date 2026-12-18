"use client";

// Sunday Archive — Settings: pair with the Windows receiver.

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import { normalizeBaseUrl, testConnection } from "@/lib/localSync/client";
import { ERROR_TEXT, type Connection } from "@/lib/localSync/types";
import { setPref, usePref } from "@/lib/storage/prefs";

export function LocalSyncCard() {
  const enabled = usePref("localSyncEnabled", false);
  const url = usePref("localSyncUrl", "");
  const key = usePref("localSyncKey", "");
  const [state, setState] = useState<Connection>("not_configured");
  const [message, setMessage] = useState("");

  const onTest = async () => {
    const baseUrl = normalizeBaseUrl(url);
    if (!baseUrl || !key) {
      setState("disconnected");
      setMessage("Enter the address (https://…) and the access key shown in the receiver.");
      return;
    }
    setState("testing");
    setMessage("");
    const res = await testConnection({ baseUrl, key });
    setState(res.ok ? "connected" : "disconnected");
    setMessage(res.ok ? `Files go to ${res.folder}` : ERROR_TEXT[res.code]);
  };

  return (
    <section aria-label="Laptop sync" className="rounded-[24px] border-2 border-ink bg-paper p-5 shadow-paper">
      <div className="flex items-center justify-between gap-3">
        <h2 className="t-stamp text-ink-soft">Laptop sync</h2>
        <Switch on={enabled} onChange={(v) => setPref("localSyncEnabled", v)} label="Send finished strips to the laptop" />
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        When on, each finished strip sends one PNG and one GIF over your Wi-Fi to the Photobooth Receiver on your Windows laptop. Nothing goes to the internet.
      </p>
      {enabled && (
        <div className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Receiver address
            <input
              className="rounded-xl border-2 border-ink bg-paper px-3 py-2 text-base"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              placeholder="https://192.168.1.20:8765"
              value={url}
              onChange={(e) => setPref("localSyncUrl", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Access key
            <input
              className="rounded-xl border-2 border-ink bg-paper px-3 py-2 text-base"
              type="password"
              autoCapitalize="off"
              autoCorrect="off"
              value={key}
              onChange={(e) => setPref("localSyncKey", e.target.value)}
            />
          </label>
          <Button variant="secondary" className="w-full justify-center" onClick={() => void onTest()} disabled={state === "testing"}>
            {state === "testing" ? "Testing…" : "Test connection"}
          </Button>
          <p className="text-sm" role="status" aria-live="polite">
            {state === "connected" ? "● Connected. " : state === "disconnected" ? "○ Not connected. " : ""}
            <span className="text-ink-soft">{message}</span>
          </p>
        </div>
      )}
    </section>
  );
}
