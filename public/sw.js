/* Sunday Archive service worker — Phase 7
 * Caches only the app shell and built-in assets.
 * NEVER caches /api/* or anything containing user photos.
 */
const CACHE = "sunday-archive-v1";
const SHELL = [
  "/",
  "/select",
  "/capture",
  "/studio",
  "/export",
  "/projects",
  "/settings",
  "/manifest.webmanifest",
  "/icon.svg",
  "/assets/tokens/tokens.css",
  "/assets/tokens/design-tokens.json",
  "/assets/layouts/layouts.json",
  "/assets/patterns/pattern-specs.json",
  "/assets/templates/index.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => null))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Never intercept API, blobs, or anything that could carry user photo data.
  if (url.pathname.startsWith("/api/")) return;
  if (req.method !== "GET") return;

  // Stickers, patterns, templates, frills — cache on first hit.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((resp) => {
            if (resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE).then((cache) => cache.put(req, copy));
            }
            return resp;
          })
          .catch(() => cached);
      })
    );
    return;
  }

  // App shell: network-first, fall back to cache when offline.
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok && req.mode === "navigate") {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return resp;
      })
      .catch(() => caches.match(req).then((c) => c || caches.match("/")))
  );
});
