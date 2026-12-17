# Release checklist

Before shipping a new version of Sunday Archive, walk through every item. Don't tick a box you haven't actually done.

## Build

- [ ] `npm run build` passes with zero TypeScript errors and zero ESLint errors.
- [ ] `npm run lint` is clean (warnings are allowed, errors are not).
- [ ] Bundle size is reasonable. The Phase 9 brief calls for lazy-loading stickers and template previews; check the production bundle for surprises.
- [ ] No new dependency has been added without a written reason in the commit message.

## iPad

- [ ] Tested on a real iPad in **portrait** and **landscape**.
- [ ] Tested in **split view** at the narrowest width.
- [ ] No horizontal scroll from 320px up.
- [ ] Camera opens over HTTPS (Vercel preview URL).
- [ ] Camera permission denied, unavailable, and busy states each show a helpful screen.
- [ ] Backgrounding the app and returning recovers the camera or offers Resume.
- [ ] The green camera indicator turns off after leaving the capture screen.
- [ ] Web Share sheet shows AirDrop on a real iPad and the file arrives intact on a Mac or iPhone.
- [ ] A 4×6 print on an AirPrint printer is correctly sized with no unexpected scaling.
- [ ] Installed Home Screen app launches fullscreen and works offline after first load.

## Editor

- [ ] Drag, pinch, rotate, double-tap text, long-press all work with touch only.
- [ ] Undo and redo are correct after 50 mixed actions.
- [ ] Locked and hidden layers behave correctly in the canvas and in export.
- [ ] Changing template layout keeps user edits where possible.
- [ ] Reopen a saved project and confirm text is still editable text (not flattened).

## Export

- [ ] Exported PNG decodes to the exact expected pixel size for every layout.
- [ ] Preview and export match visually (diff under a small tolerance).
- [ ] PNG, JPEG and PDF all produce valid files.
- [ ] Print sheet renders two identical strips with the optional cut line.
- [ ] No canvas exceeds the iOS Safari ~16.7M pixel limit.

## Laptop sync (see docs/LOCAL_SYNC.md)

Headless-verified on Linux (Chromium + the receiver in `--http` mode): pairing UI, wrong-key message, the full Done → Export flow, exactly one PNG (600 dpi pHYs) + one GIF arriving, "Saved as …", idempotent re-entry. These are the rows that still need a real device:

- [ ] iPad: install the receiver's CA profile and turn on full trust (the kit's `IPAD_TRUST.md`), then Settings → Test connection shows Connected over HTTPS.
- [ ] Studio → Done → Export on the iPad: one PNG and one GIF land in `C:\Photobooth\Photos`, named `YYYY-MM-DD_Sunday-NNNN`.
- [ ] The saved GIF animates in Photos after Save Image from the share sheet.
- [ ] Wi-Fi drop mid-upload, then reopen Export: the file resumes, no duplicate is stored.
- [ ] Close the tab during an upload; the next visit resends and the receiver deduplicates by hash.
- [ ] Kiosk idle reset during an upload keeps the queued file (pair before enabling event mode).
- [ ] The laptop's IP changes: the receiver re-issues its certificate and the iPad needs no new trust.
- [ ] Older iPad: the 2x PNG renders on 3:4 and 1:1 shapes (1x fallback otherwise).
- [ ] Windows: PyInstaller build (`build.bat`) runs on a clean Windows 11 laptop with no Python; the firewall rule covers Private networks only.
- [ ] The receiver's `allowed_origins` holds the real production origin (a wrong origin fails only in the browser).

## Storage

- [ ] Close and reopen the app and the project returns exactly, photos included.
- [ ] Forced quota error shows a message and loses nothing.
- [ ] Importing a malformed template fails safely with a readable reason.
- [ ] Duplicate, rename, delete all work.

## Accessibility

- [ ] VoiceOver pass over Home, Select, Capture and Export.
- [ ] Keyboard tab order is logical on Home.
- [ ] Every tappable element is at least 44×44 px.
- [ ] Body text contrast against `#FBF7F2` is at least 4.5:1.
- [ ] Focus rings are visible.
- [ ] `prefers-reduced-motion` is respected.

## Privacy & security

- [ ] No analytics or third-party trackers are loaded.
- [ ] SVG uploads are rejected at the uploads panel.
- [ ] Import validation fuzzed with unknown element types and missing assets.
- [ ] No user photo appears in any Cache Storage entry (inspect in DevTools).
- [ ] `docs/PRIVACY.md` is up to date.

## Docs

- [ ] `README.md` is current.
- [ ] `docs/LICENSES.md` lists every bundled asset and its licence.
- [ ] `docs/RELEASE_CHECKLIST.md` (this file) has been walked through.
- [ ] `docs/DEPLOYMENT.md` reflects the current headers and CSP.

## Browser matrix

- [ ] iPad Safari
- [ ] desktop Safari
- [ ] Chrome
- [ ] Edge

## Known risks

List anything you couldn't test, any platform bug you had to work around, and any feature you marked as future. Be honest.
