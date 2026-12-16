# Licenses

## Code

Sunday Archive's source code is original to this project. The original product name "Boothlev" and the `armiko/boothlev` repository were the inspiration referenced by the master brief but were **not** forked or copied. No code from `armiko/boothlev` is included in this repository.

## Fonts

All four bundled fonts are licensed under the SIL Open Font License (OFL) 1.1, and are self-hosted via Fontsource:

- **Fraunces** — Copyright 2020 The Fraunces Project Authors (github.com/undercasetype/Fraunces), OFL 1.1. [@fontsource-variable/fraunces](https://www.npmjs.com/package/@fontsource-variable/fraunces)
- **Instrument Sans** — Copyright 2022 The Instrument Sans Project Authors (github.com/Instrument/instrument-sans), OFL 1.1. [@fontsource-variable/instrument-sans](https://www.npmjs.com/package/@fontsource-variable/instrument-sans)
- **Gaegu** — Copyright 2018 The Gaegu Project Authors, OFL 1.1. [@fontsource/gaegu](https://www.npmjs.com/package/@fontsource/gaegu)
- **DM Mono** — Copyright 2020 The DM Mono Project Authors (github.com/googlefonts/dm-mono), OFL 1.1. [@fontsource/dm-mono](https://www.npmjs.com/package/@fontsource/dm-mono)

The OFL allows free use, modification and redistribution with attribution. See each package's `LICENSE` file in `node_modules` for the full text.

## Stickers

The 12 sticker SVGs in `public/assets/stickers/` (blossom, bow, cherry, cloud, daisy, film-tab, heart, sparkle, star, text-badge, ticket-stub, washi-tape) are original geometric drawings produced for this asset pack and use only the palette in `public/assets/tokens/tokens.css`.

## Patterns

The pattern SVGs and `pattern-specs.json` in `public/assets/patterns/` are original geometric tile drawings produced for this asset pack. The renderer redraws every pattern on canvas from the specs, so colour, scale, rotation and opacity stay editable.

## Frills

The frill SVGs in `public/assets/frills/` (scallop-edge, pearl-dots, lace-lines, stitched-border, film-bars, sprockets) are original drawings produced for this asset pack.

## Templates

The 30 template JSON files in `public/assets/templates/` (mirrored in `src/data/templates/`, which the app imports) are original to this asset pack. They are grouped in six families: Sky, Soft, Film, Gallery, Fresh and Scrapbook.

## Sample photos

The six sample placeholders in `public/assets/samples/` are photographs supplied by the project's owner (their own dog), used so previews show a subject instead of empty boxes: three photos, each once full frame and once centre-zoomed. They are the owner's own pictures and ship with their permission: see `docs/SAMPLES.md`. If you swap in other photographs, make sure you have the rights to them and add the source here.

## Sounds

The WAVs in `public/assets/audio/` (tick, tick-last, shutter-click, printer-feed, print-ding) are original productions made for this project — synthesized, not sampled from third-party libraries.

## Vendored code

- **gifenc** — Copyright (c) 2017 Matt DesLauriers, MIT. The minified ESM build (`dist/gifenc.esm.js` v1.0.3) is vendored at `src/lib/exporter/vendor/gifenc.js` so GIF export works without an extra npm dependency; the full license text is beside it in `gifenc.LICENSE.md`.

## Dependencies

| Package | License |
| --- | --- |
| next | MIT |
| react / react-dom | MIT |
| zustand | MIT |
| tailwindcss | MIT |
| lucide-react | ISC |
| pdf-lib | MIT |
| @fontsource-variable/fraunces, @fontsource-variable/instrument-sans, @fontsource/gaegu, @fontsource/dm-mono | MIT (packages), OFL 1.1 (fonts) |

Run `npm ls` to inspect the full dependency tree.
