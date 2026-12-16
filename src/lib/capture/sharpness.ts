// A cheap focus score for Pick's "auto-pick best": downscale, greyscale, then
// the variance of the Laplacian. No ML — just enough to prefer the sharper of
// two otherwise equal shots. Cached per image.

const cache = new Map<string, Promise<number>>();

export function sharpnessScore(img: HTMLImageElement): Promise<number> {
  const key = img.src || `${img.naturalWidth}x${img.naturalHeight}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const score = new Promise<number>((resolve) => {
    const w = 48;
    const h = 36;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      resolve(0);
      return;
    }
    ctx.drawImage(img, 0, 0, w, h);
    let data: Uint8ClampedArray;
    try {
      data = ctx.getImageData(0, 0, w, h).data;
    } catch {
      resolve(0);
      return;
    }
    const gray = new Float32Array(w * h);
    for (let i = 0; i < gray.length; i += 1) {
      gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    }
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const i = y * w + x;
        const lap =
          4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
        sum += lap;
        sumSq += lap * lap;
        n += 1;
      }
    }
    if (n === 0) {
      resolve(0);
      return;
    }
    const mean = sum / n;
    resolve(sumSq / n - mean * mean);
  });
  cache.set(key, score);
  return score;
}
