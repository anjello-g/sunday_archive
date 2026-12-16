// Sunday Archive — booth sounds. Tiny WAVs from the upgrade pack: a tick on
// each second (the last one is louder), a click on the shutter. The sounds are
// opt-in (Settings → Tick sound), and only play after a user gesture.

const cache = new Map<string, HTMLAudioElement>();

function audio(path: string): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  let a = cache.get(path);
  if (!a) {
    a = new Audio(path);
    a.preload = "auto";
    a.volume = 0.35;
    cache.set(path, a);
  }
  return a;
}

function play(a: HTMLAudioElement | null) {
  if (!a) return;
  try {
    a.currentTime = 0;
    void a.play().catch(() => {});
  } catch {
    // Sound is a nicety; never let it break the booth.
  }
}

export function playTick(urgent: boolean) {
  play(audio(urgent ? "/assets/audio/tick-last.wav" : "/assets/audio/tick.wav"));
}

export function playShutterClick() {
  play(audio("/assets/audio/shutter-click.wav"));
}
