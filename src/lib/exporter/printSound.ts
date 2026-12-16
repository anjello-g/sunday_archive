// Sunday Archive — print machine sounds (print plan, section 03).
//
// printer-feed.wav chirps along the ten feed steps: the file is pre-aligned to
// the print timeline (first chirp at 400 ms, one every 220 ms), so it starts
// exactly when the printing state begins. print-ding.wav lands at 2.6 s.
//
// Both are opt-in (Settings → "Tick sound") and stay silent unless audio was
// unlocked on an earlier tap — Safari only starts audio inside a gesture, and
// entering Export is not a tap. If the unlock never happened, we fail silent:
// nothing throws, the animation just runs without sound.

let ctx: AudioContext | null = null;
const buffers = new Map<string, AudioBuffer>();
let sources: AudioBufferSourceNode[] = [];
// Guards against a slow decode finishing after Skip/cleanup: a source that
// was scheduled for a run that already ended must never start.
let generation = 0;

/** Call from a user-gesture handler ("Looks good", "Done", "Print again") to unlock audio. */
export function unlockPrintAudio(): void {
  if (typeof window === "undefined") return;
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    // A context Safari killed (closed, or suspended so long that resume()
    // refuses) is replaced with a fresh one — inside this tap, so it starts
    // running. Without this, one suspended context silences every later
    // export of the session.
    if (!ctx || ctx.state === "closed") {
      ctx = new AC();
      return;
    }
    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => {
          if (ctx && ctx.state !== "running") ctx = new AC();
        })
        .catch(() => {
          ctx = new AC();
        });
    }
  } catch {
    // No WebAudio here; the print stays silent.
  }
}

async function bufferFor(url: string): Promise<AudioBuffer | null> {
  if (!ctx) return null;
  const cached = buffers.get(url);
  if (cached) return cached;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(bytes);
    buffers.set(url, buf);
    return buf;
  } catch {
    return null;
  }
}

function schedule(url: string, delayS: number, gen: number): void {
  if (!ctx || ctx.state !== "running") return;
  void bufferFor(url).then((buf) => {
    if (!buf || !ctx || gen !== generation || ctx.state !== "running") return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(ctx.currentTime + delayS);
    sources.push(src);
    src.onended = () => {
      sources = sources.filter((s) => s !== src);
    };
  });
}

/** Feed chirps (pre-aligned file, starts now) + the ding at 2.6 s. */
export function startPrinterSounds(): void {
  if (!ctx || ctx.state !== "running") return; // not unlocked: stay silent
  const gen = ++generation;
  stopPrinterSources();
  schedule("/assets/audio/printer-feed.wav", 0, gen);
  schedule("/assets/audio/print-ding.wav", 2.6, gen);
}

/** Skip / unmount: anything still scheduled stops. */
export function stopPrinterSounds(): void {
  generation += 1;
  stopPrinterSources();
}

function stopPrinterSources(): void {
  sources.forEach((s) => {
    try {
      s.stop();
    } catch {
      // Already finished.
    }
  });
  sources = [];
}

// Dev-only: the checks simulate the pick/studio taps that unlock audio.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__unlockPrintAudio = unlockPrintAudio;
}
