# Laptop sync

Optional. Sends one PNG and one GIF of every finished strip from the iPad to the Windows "Photobooth Receiver" over your own Wi-Fi. Off by default; photos otherwise never leave the device.

- Setup: start the receiver, trust its certificate once on the iPad (see the kit's `IPAD_TRUST.md`), then Settings -> Laptop sync.
- What is sent: the 2x PNG with background (600 dpi metadata; 1x / 300 dpi if the iPad canvas limit forces it) and the same GIF the Export page shares. Nothing else (no JPEG, PDF, print sheet, thumbnails).
- Reliability: files are queued in IndexedDB, hashed (SHA-256), and removed only after the receiver confirms the same hash. A closed tab or a dropped connection resumes on the next visit to Export.
- Code: `src/lib/localSync/*`, `components/settings/LocalSyncCard.tsx`, `components/export/LocalSyncStatus.tsx`. Protocol: the kit's `PROTOCOL.md`.
- CSP: if you add one, allow `connect-src https:` (see DEPLOYMENT.md).
