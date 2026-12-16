# Sample portraits

`public/assets/samples/sample-1.jpg` … `sample-6.jpg` are the six photos every preview shows: the Select preview, the Home wall and the style rolls. The brief asks for a bundled sample set so no preview ever shows empty boxes.

| File | In the picture |
| --- | --- |
| `sample-1.jpg` | Cream terrier mix lying down, head up, on a yellow chevron blanket, pink wall behind |
| `sample-2.jpg` | The same dog on a tiled floor, looking up mid-yawn, happy expression |
| `sample-3.jpg` | The same dog in extreme close-up, panting, tongue out |
| `sample-4.jpg` | Closer crop of the blanket shot (slot 1's photo, zoomed) |
| `sample-5.jpg` | Closer crop of the floor shot (slot 2's photo, zoomed) |
| `sample-6.jpg` | Closer crop of the close-up (slot 3's photo, zoomed) |

## What they are

Three photographs supplied by the project's owner (their own dog), each used twice — once as the full frame and once as a gentle centre zoom — so the six preview slots do not read as three duplicated pairs. They are 3:4 portrait, 900 x 1200, about 120–150 KB each. The owner's own pictures, so the project can ship them as placeholders.

## How to replace them

1. Prepare six photos, 800 x 600 or larger in any aspect (portrait 3:4 also works; the app cover-crops each photo into its slot). Booth-style snapshots read best: one subject, centred, facing the camera, plain backdrop.
2. Name them `sample-1.jpg` to `sample-6.jpg` and overwrite the files in `public/assets/samples/`. The order is the slot order every preview uses: 1 is the first cut.
3. If you use JPEGs under 100 KB each the previews stay quick to load. Nothing else needs to change: `src/lib/rendering/samplePhotos.ts` reads exactly these six paths.
4. Update the table above so the description matches your photos.

If you ship your own photos, make sure you have the rights to them (your own pictures, or licensed stock), and add the source to `docs/LICENSES.md`.

## Regenerating this set

`scripts/make_user_samples.py` in the delivery folder rebuilt the current set from the three supplied originals (full frame + 82% centre zoom per photo). The older AI-portrait generator remains in `scripts/make_samples.sh` and `scripts/make_samples.mjs` in the project's delivery folder.
