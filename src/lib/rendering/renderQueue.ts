// Sunday Archive — one strip render at a time, each after a frame.
//
// A screen can hold thirty previews (the Select rolls, the Studio sheet). They
// queue their renders here so the first paint and taps stay quick.

let queue: Promise<unknown> = Promise.resolve();

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Runs `job` after the queued renders, in its own animation frame. */
export function enqueueRender<T>(job: () => Promise<T> | T): Promise<T> {
  const run = queue.then(async () => {
    await nextFrame();
    return job();
  });
  // A failed render must not stall the ones behind it.
  queue = run.catch(() => undefined);
  return run;
}
