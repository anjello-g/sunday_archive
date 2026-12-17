# Privacy

Sunday Archive is local-first. **Your photos stay on your device.**

## What we store

- **IndexedDB** holds your saved projects and the JPEG photo blobs they contain. This storage lives in your browser, on your device.
- **localStorage** holds small preferences only: whether the camera preview is mirrored, the countdown length, the last layout and template you used.
- **Cache Storage** (the service worker) holds the app shell and built-in assets (templates, patterns, stickers, frills, fonts) so the app starts offline. **No user photo is ever cached.**

## What leaves the device

Nothing, unless you tap **Share** in the Export screen. Sharing uses the browser's Web Share API, which opens the iPad share sheet. From there, AirDrop, Messages, Save Image and Print are all handled by the operating system — Sunday Archive itself does not transmit any photo.

**Laptop sync (opt-in, off by default).** If you switch on Laptop sync in Settings, each finished strip sends one PNG and one GIF to the Windows receiver you paired, over your own Wi-Fi. The files go straight from the iPad to that laptop and nowhere else; no server of ours is involved. The address and access key are kept in this browser's localStorage. Files wait in IndexedDB until the laptop confirms it saved them, then they are removed from the queue.

The future Phase 8 (Vercel Blob + QR sharing) is **not built yet**. When it is, it will be explicit and opt-in: nothing uploads until you tap **Share by QR** and accept a consent screen that states what is uploaded, where, for how long, and that anyone with the QR code can view it.

## What we don't do

- No analytics.
- No third-party trackers.
- No advertising.
- No remote logging of photo content.
- No accounts.

## Storage persistence

iPadOS Safari can clear site storage for apps you haven't used in about 7 days. Installing Sunday Archive to your Home Screen protects your photos. The Settings screen shows your current storage usage and offers a "Request persistent storage" button.

## Deleting your data

Open **My projects**, tap the trash icon on any project, and confirm. The project's photos are removed from IndexedDB. You can also clear all site data for the domain in iPad Settings → Safari → Advanced → Website Data.
