# Deployment

Sunday Archive is a standard Next.js app and deploys cleanly to Vercel.

## Vercel

1. Push the repository to GitHub.
2. In Vercel, **New Project → Import** the repository.
3. Framework preset: **Next.js**.
4. No environment variables are required for the core app. Phase 8 (Vercel Blob + QR sharing) is not built yet.
5. Deploy. Vercel will give you a production URL over HTTPS.

> The camera requires HTTPS. Vercel preview URLs (`*.vercel.app`) are HTTPS and work for iPad testing.

## Headers

`next.config.mjs` already sets:
- `Permissions-Policy: camera=(self)`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: SAMEORIGIN`
- `Service-Worker-Allowed: /` for `/sw.js`

Consider adding a strict Content-Security-Policy once Phase 8 (which needs `blob:` URLs and signed fetch routes) is scoped. A safe starting CSP for the core app:

```
default-src 'self';
img-src 'self' blob: data:;
style-src 'self' 'unsafe-inline';
font-src 'self';
script-src 'self';
connect-src 'self';   # Laptop sync needs the laptop's address too: see docs/LOCAL_SYNC.md
frame-ancestors 'self';
```

## Laptop sync and CSP

Laptop sync sends files to an address the user types in (a private IP such as `https://192.168.1.20:8765`), so it cannot be listed in `connect-src` ahead of time. If you add the CSP above, use `connect-src 'self' https:` (or leave `connect-src` out). The receiver itself only accepts the origins in its own `allowed_origins` setting.

## PWA / install on iPad

The web manifest is at `public/manifest.webmanifest`. iOS meta tags come from the root layout's `metadata` export. Install on iPad:

1. Open the production URL in Safari.
2. Tap **Share → Add to Home Screen**.
3. Open from the Home Screen icon — it launches fullscreen and works offline.

## Service worker

`public/sw.js` precaches the app shell and built-in assets (`/assets/stickers/*`, `/assets/patterns/*`, `/assets/templates/*`). It **never** caches `/api/*` or anything containing user photos. The cache version is `sunday-archive-v1`; bump it on every release.

## Build locally

```bash
npm install
npm run build
npm run start
```

`npm run build` is the contract — it must pass with zero TypeScript errors.
