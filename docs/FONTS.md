# Fonts

All four families are SIL Open Font License 1.1 (free to bundle and self-host) and are self-hosted through Fontsource. Nothing is requested from Google Fonts at runtime, so fonts render offline and canvas export can wait for the same files. Check the `LICENSE` file inside each package when you upgrade it.

| Role | Family | What is loaded | Fontsource package | CSS family names |
|---|---|---|---|---|
| Display (hero words, big numbers, strip titles) | Fraunces | Variable: wght 100-900, opsz 9-144, SOFT 0-100, WONK 0-1. Full-axes build, normal + italic. Used at weight 700-900 with SOFT 100. | `@fontsource-variable/fraunces` (`full.css`, `full-italic.css`) | `"Fraunces Variable"` in the DOM, `"Fraunces Soft"` on canvas |
| UI and body (buttons, labels, forms) | Instrument Sans | Variable wght 400-700, normal | `@fontsource-variable/instrument-sans` | `"Instrument Sans Variable"` |
| Hand accent (captions on strips, one note per screen) | Gaegu | 400 and 700, Latin and Hangul | `@fontsource/gaegu` | `"Gaegu"` |
| Stamp (dates, frame numbers, tiny caps labels) | DM Mono | 400 and 500 | `@fontsource/dm-mono` | `"DM Mono"` |

They are imported once in `src/app/layout.tsx`; the CSS variables that point at them live in `public/assets/tokens/tokens.css`.

## Canvas and SOFT 100

Canvas 2D has no `font-variation-settings` API, so a `ctx.font` string cannot ask for Fraunces' soft terminals. `src/app/globals.css` therefore declares a second family, `"Fraunces Soft"`, whose `@font-face` rules point at the same Fraunces files (one download) and add `font-variation-settings: "SOFT" 100`. The renderer's `getCSSFont("Fraunces")` returns that family first and falls back to `"Fraunces Variable"`, so on a browser that ignores the descriptor the strip still renders in Fraunces.

## Waiting for fonts

Call `awaitFonts(...)` from `src/lib/rendering/renderer.ts` before drawing. It runs `document.fonts.load()` for every family, style and weight a template actually uses (with the text that will be drawn, so the right Hangul subsets load), then waits for `document.fonts.ready`. `awaitFonts()` with no argument loads the standard kit. Preview and export both go through the same renderer, so both wait the same way.

## Hangul

Gaegu carries Korean captions and its Hangul subsets load on demand. Instrument Sans is the fallback for any glyph Gaegu lacks.

## Replacing a font

1. `npm view @fontsource-<name>` first; only OFL fonts are allowed.
2. Import the CSS in `src/app/layout.tsx` and update `--font-*` in `public/assets/tokens/tokens.css`.
3. Update `getCSSFont` and `FONT_KIT` in `src/lib/rendering/renderer.ts` and every `fontFamily` in the templates.
4. Add the font to `docs/LICENSES.md`.
