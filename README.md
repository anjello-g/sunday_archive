# Sunday Archive

> four cuts, one little memory.

An iPad-first Korean four-cut photobooth studio, running local-first in the browser. 7 layouts × 3 photo shapes (4:3, 3:4, 1:1), 30 templates, one Canvas 2D renderer for preview and export, photos that stay on the device.

## Quickstart

```bash
npm install
npm run dev
```

Open http://localhost:3000 in your browser. The app is iPad-first but works on any modern desktop or mobile browser.

> The camera only works on HTTPS or on `localhost`. For real iPad testing, deploy to Vercel (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)) and open the preview URL on the iPad.

## The booth, in one paragraph

**One tap = one photo.** Tapping the shutter starts a visible timer (3 / 5 / 10 s, cycled from the pill beside it); the yellow ring drains around the button, the orb counts 3 → 2 → 1 (the last second runs tomato), and the photo is taken at zero. Tap again during the timer to cancel — nothing is taken. The shutter waits for the camera's exposure to settle first ("warming up", usually a second or two), the exposure settles again just before each capture, and a shot much darker than the preview was a moment before is re-taken (at most twice) — so the first photo of a visit is no longer the dark one. The camera is raised once for the visit instead of per shot, which is what restarted the exposure every time. Auto set (the whole set from one tap) is opt-in and off by default. The shot pills are the real layout — one pill, that many cuts — and the camera window and the saved frame both keep the chosen shape's ratio (4:3 / 3:4 / 1:1), so what you see is what the strip crops. Camera quality (Settings) offers Standard (720p preview, 1600 px photos) or Maximum — the camera's largest size, JPEG 0.95, no 1600 px cap, the real size shown live in the booth; an honest ceiling, since Safari exposes video modes, not still megapixels. On a turned iPad the frame is rotated upright before the crop (Photo rotation in the booth sheet is the escape hatch), and phone-like framing (Maximum only) crops the wide iPad view to a phone-photo window. `?debug=1` on the booth shows brightness, sizes and orientation for the on-device pass. Shots stay in the reel if you leave; a draft in IndexedDB lets Home offer "Continue your last strip". A ↻ on any filled slot retakes just that photo. On Export the strip prints from a little counter machine: the ticket feeds out of the slot in ten printer steps while the image develops from grey into colour, settles, is released, and three stickers slap on (about 3.7 s, skippable, replayable — it never blocks Share / Save / Print, and with reduced motion it simply appears printed). Export can save the shots as a GIF, stamped with your strip-text line when it is on. Event mode (Settings) resets the booth after 60 s idle and hides Projects and Settings behind a long-press on the wordmark. Full screen is a button on Home (and in the event-mode staff card); with "Full screen" on in Settings, Start the booth enters it by itself — iPhone Safari has no Fullscreen API, so it shows an Add to Home Screen card instead. The zoom lock (Settings, default on) stops pinch and double-tap zoom, so the booth never drifts off screen; Studio keeps its own pinch for stickers. Strip text (Settings) puts one line of your own words in the footer of every style — the style's fonts, colours and place stay, an edit in Studio still wins, saved strips keep the words they were made with, and {{date}} inserts the date. The Strip Wall can be turned off in Settings: finished strips are then kept nowhere (share or laptop-sync them before leaving), existing strips stay until deleted, and a strip reopened from the wall still updates in place. Photos never leave the device.

## What's in here

```
src/
  app/
    layout.tsx              # Root layout: fonts, viewport-fit, manifest, SW
    globals.css             # Tokens, Tailwind layers, design kit, motion
    page.tsx                # Home: curtain, wall, Start, Continue card
    select/page.tsx         # Layout / shape / style grid + shuffle dice
    capture/page.tsx        # Booth: shape-ratio window, shot pills = layout, timer, retake
    studio/page.tsx         # Layered touch editor
    export/page.tsx         # PNG / JPEG / PDF + Web Share + print; print machine
    projects/page.tsx      # Saved projects (IndexedDB) — the Strip Wall
    settings/page.tsx      # Camera & booth, timer preview, storage
    dev/ui/page.tsx         # UI kit gallery (development only; 404 in prod)
    error.tsx / not-found.tsx
  components/
    ui/                     # Button, Chip, Card, OptionTile, TopBar, BottomSheet, IconMenu, …
    home/BoothWall.tsx      # Rendered strips on the curtain (pointer parallax)
    select/                 # LivePreview, StyleRolls, StepCards, BackdropPicker, …
    capture/                # SlotStrip, CountdownOrb, ShutterButton, TimerPill
    studio/                 # StudioCanvas + tool panels + Layers + Properties
    export/PrintMachine.tsx # the ticket printer: 10-step feed, develop, release, stickers
  lib/
    layouts.ts              # typed access to layouts.v2.json (layouts × shapes)
    rendering/renderer.ts   # THE renderer facade: renderStrip + options
    rendering/draw.ts       # element drawing (photos, text, stickers, frills)
    rendering/layout.ts     # text band planning + sticker avoidance
    rendering/assets.ts     # image cache + font loading
    rendering/types.ts      # PhotoSource / RenderOptions
    rendering/patterns.ts   # tileable patterns, drawn from pattern-specs.json
    templates/index.ts      # schema v1 + validator + templates
    editor/document.ts      # document model + capped undo/redo history
    capture/useCamera.ts    # camera hook, shape-ratio capture, device enum, recovery
    capture/exposure.ts     # brightness sampling: the warm-up gate + dark-frame guard
    capture/filters.ts      # booth looks (Warm / B&W / Film), baked with getImageData
    capture/sound.ts        # tick + shutter click WAVs
    capture/sharpness.ts    # cheap focus score for Pick's auto-pick
    capture/flyThumb.ts     # the shot drops from camera/sheet into its slot
    storage/idb.ts          # IndexedDB wrapper with migrations
    storage/projects.ts     # projects + photo blobs
    storage/prefs.ts        # localStorage prefs
    templates/footerText.ts # strip text: one footer line on every style (frozen on save)
    session/autosave.ts     # saves a finished strip to the Projects wall (skipped when the wall is off)
    session/draft.ts        # booth draft in IndexedDB + Home "Continue"
    exporter/index.ts       # PNG / JPEG / PDF + Web Share + 2-up print sheet
    exporter/gif.ts         # animated GIF of the shots (vendored gifenc)
    exporter/printSound.ts  # print-machine chirps + ding (WebAudio, tap-unlocked)
    session/kiosk.tsx       # event mode: 60 s idle reset
    display/fullscreen.ts   # Fullscreen API helper (webkit prefix) + useFullscreen
    display/DisplayController.tsx # zoom lock: iOS pinch, multi-touch, Ctrl+wheel and +/−/0
  store/session.ts          # Zustand: selection, shots, favourites, retake, history
  types/index.ts            # shared types from the asset pack JSON shapes

public/
  assets/
    layouts/ … patterns/ … templates/ … stickers/ … frills/ … tokens/
    audio/*.wav             # tick, tick-last, shutter-click, printer-feed, print-ding
    samples/                # sample portraits for the wall and previews
  manifest.webmanifest
  sw.js                     # caches app shell + built-in assets only
  icon.svg

tests/
  smoke.mjs                 # Playwright flow on Chromium's fake camera
  golden.mjs                # golden-image renderer test
  golden/*.png              # the recorded strips
```


## How to add a template

1. Copy `public/assets/templates/plain-cream.json` to a new file (e.g. `my-template.json`).
2. Edit `id`, `name`, `audience` (`soft` / `men` / `unisex`), `category`, `tags`, `background`, `photoFrame`, `elements`.
3. Add the template's id to `public/assets/templates/index.json`.
4. Add an `import` line and an entry in `RAW_TEMPLATES` in `src/lib/templates/index.ts`.

The validator at `src/lib/templates/index.ts` runs against every template at module load. A bad template throws a `TemplateValidationError` listing every reason.

## Architecture rules

- **One renderer.** `src/lib/rendering/renderer.ts` is the only place that draws a strip. The studio preview, the template thumbnails, and the export pipeline all call `renderStrip`. This is how preview matches export.
- **Templates are data.** No template is hard-coded into a page component. Every template lives in `public/assets/templates/*.json`.
- **Photo slots come from layouts.v2.json.** Every `layout:shape` pair (7 layouts × landscape 4:3 / portrait 3:4 / square 1:1) is data; the renderer synthesises a `PhotoSlotElement` per slot using the template's `photoFrame` defaults unless an override exists. Portrait and square entries are generated by `scripts/gen-layouts-v2.mjs` following the file's own rule (photo width stays, the canvas grows, spare height becomes header/footer).
- **Photos are Blobs.** Captured frames are JPEG Blobs decoded to `HTMLImageElement` via `URL.createObjectURL`. Never base64 strings.
- **Editor never flattens.** User overrides live in `elementOverrides` in the Zustand store. The renderer merges them with the template at draw time.
- **Pointer Events only.** The studio canvas uses `onPointerDown/Move/Up`. Two-finger pinch resizes + rotates; one finger drags.
- **The timer is cancellable.** Every take carries a run id; a cancelled run can never fire later. Leaving the booth by any route bumps the id.
- **A draft is not a project.** The booth draft (shots + selection) lives under the `meta` store key `draft`; only a finished strip reaches the Projects wall.

## iPad notes that shaped the code

- `viewport-fit=cover` + `env(safe-area-inset-*)` everywhere.
- `100dvh`, never `100vh`.
- 44×44 minimum tap targets (`.tap-target` class, Tailwind `min-w-tap min-h-tap`).
- `touch-action: none` on the studio canvas.
- `playsInline muted autoPlay` on the capture video.
- `document.visibilitychange` to recover an interrupted camera stream.
- Filters use offscreen `getImageData`, never `ctx.filter` (Safari).
- Web Share is called inside the user tap with a pre-rendered File.
- Sounds are opt-in and only play after a user gesture.

## Phone notes (improvement plan)

The booth now assumes an iPhone as well as an iPad. What changed, and what to check on the phone:

- Camera: the live preview asks for 1280 × 720 at 24 fps instead of 1080p at 30. The photo for each shot is taken separately: a camera photo where the browser can take one, otherwise a frame with the camera briefly raised to 1080p during the timer. The camera light goes off the moment the app is hidden (another app, the lock screen) and comes back on return. The console shows one line per start: `[Sunday Archive] camera: 1280x720 at 24 fps`.
- Editor: on a phone (under 640 px) the tools are a bottom sheet of at most 40% of the screen, and the strip fits in the space above it. Handles are 28 px with 44 px touch areas. A frill is chosen by tapping its band; its edge is changed with the Top / Bottom / Sides / Frame chips.
- Export: "Save to Photos" and "AirDrop" open the system share sheet with the image file only; tap Save Image or pick a device. "Save as file" is a download and goes to Files on iPhone and iPad. When the share sheet is missing (an http:// address, a browser without share) the strip is shown as a picture to press and hold, with the reason in words.
- Phase 5 of the plan (a Capacitor app wrapper) was not built: it needs a Mac with Xcode and an Apple ID, and the share sheet route already reaches Photos and AirDrop.

Phone checklist (on the phone, over https://):

1. Ten minutes in the booth without the phone getting hot; the camera light is off after switching to another app.
2. Drag a sticker for ten seconds: smooth, and one Undo puts it back.
3. Add a sticker with the tool sheet open: the strip stays visible above the sheet.
4. Tap a text line, a sticker and a frill: each is selected on the first tap; tap the same spot again to get the item underneath.
5. Change a frill's edge with the four chips.
6. Export: Save to Photos shows Save Image and the picture lands in Photos, not Files; the AirDrop row is present.
7. Open the page over http:// on purpose: the app says why sharing is off and offers press and hold.

## Testing

```bash
npm run dev                # in one shell (tests drive localhost:3000)
npm test                   # smoke flow + golden-image renderer test
npm run test:golden:update # re-record goldens after an intended visual change
```

The smoke test walks the booth on Chromium's fake camera: one tap = one photo,
cancel, the leave sheet, Pick's auto-pick and drag-to-reorder, Studio, Export
and the gated `/dev/ui`. The golden test renders three strips through the real
renderer and compares pixels against `tests/golden/*.png` — it is what keeps
the renderer split honest. CI (`.github/workflows/ci.yml`) builds and runs both.

`scripts/qa-shapes.mjs` (in the outer workspace, not shipped) drives the shape
system end to end: the Shape step, the pill row as the real layout, the
layout-aware Pick strip, the filled 8-cut preview and the export page hydration.

## Privacy

Photos never leave the device unless you share them or switch on opt-in Laptop sync (see [docs/LOCAL_SYNC.md](docs/LOCAL_SYNC.md)). The QR-share feature is intentionally not built — see [docs/PRIVACY.md](docs/PRIVACY.md). No analytics, no third-party trackers.

## License

See [docs/LICENSES.md](docs/LICENSES.md).
