# Open-source sticker sources (links)

Licenses below were checked against each project's own repo or site (Dec 2026). Always re-read the license of the exact folder or file you download before shipping.

## Tier 1: use freely (no share-alike)

| Source | Link | License | Best for | Credit needed? |
|---|---|---|---|---|
| Openclipart | https://openclipart.org | CC0 (public domain) | Christmas trees, ornaments, bells, turkeys, leaves, pumpkins; any SVG you can recolor | No |
| FreeSVG (mirror of Openclipart) | https://freesvg.org/by/OpenClipart | CC0 for the OpenClipart author's files | Same files, easier browsing and PNG download | No |
| Fluent Emoji (Microsoft) | https://github.com/microsoft/fluentui-emoji | MIT | Glossy 3D-style holiday emoji (tree, gift, turkey, pumpkin, snowman) | Keep the MIT notice |
| Noto Emoji (Google) | https://github.com/googlefonts/noto-emoji | Apache 2.0 (check the `svg/` folder's LICENSE) | Flat, friendly emoji | Keep the license notice |
| Twemoji (community fork) | https://github.com/jdecked/twemoji | CC BY 4.0 | Flat emoji, huge coverage | Yes, credit line |
| Cocomaterial | https://cocomaterial.com | CC0 | Hand-drawn doodle illustrations | No |
| Public Domain Vectors | https://publicdomainvectors.org | CC0 | General vector clipart | No |
| Kenney | https://kenney.nl/assets | CC0 | Game-style packs; the Holiday Kit (https://www.kenney.nl/assets/holiday-kit) is 3D models, so render them to PNG first | No |
| OpenGameArt (filter to CC0) | https://opengameart.org | Per file, pick CC0 only | Pixel-art pumpkins and other seasonal items | Depends on file |
| Pixnote Pixels, Thanksgiving | https://pixnote.net/en/pixels/season/thanksgiving/ | CC0 | Pixel-art Thanksgiving set (retro-arcade look) | No |

## Tier 2: allowed, but with conditions

| Source | Link | License | Condition |
|---|---|---|---|
| OpenMoji | https://openmoji.org (repo: https://github.com/hfg-gmuend/openmoji) | CC BY-SA 4.0 | Credit line required: "All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0". Modified artwork must stay CC BY-SA. Files are available at `cdn.jsdelivr.net/gh/hfg-gmuend/openmoji/color/svg/<HEX>.svg` |
| Noto Emoji Animation (animated emoji, useful for GIF ideas) | https://googlefonts.github.io/noto-emoji-animation/ | CC BY 4.0 (reported by a third-party license table; confirm on the project page) | Credit required |
| Wikimedia Commons (Thanksgiving, Turkeys categories) | https://commons.wikimedia.org | Per file | Read each file's license |
| Library of Congress, Thanksgiving in History | https://www.loc.gov | Per item | Vintage prints, check rights statement |
| Cleveland Museum of Art Open Access | https://www.clevelandart.org/open-access | CC0 | Vintage turkey and harvest artwork; search matches the word, so expect to filter |

## Not recommended (looks free but is not open)

- Icons8 free illustrations: free "with credit" only for some pieces, subscription for the rest.
- JoyPixels animations: paid license for public or commercial use.
- Flaticon, Freepik free tiers: attribution and per-asset terms.

## Suggested search keywords

Christmas: christmas tree, ornament, candy cane, gingerbread, santa hat, snowflake, holly, stocking, bell, mitten, snowman, wreath, star lantern, reindeer, poinsettia, gift.
Thanksgiving: turkey, pumpkin, maple leaf, acorn, pumpkin pie, corn, sunflower, wheat, cornucopia, cider, scarecrow.
Aesthetic: disco ball, strawberry, tulip, daisy, bow, ribbon, pearl, butterfly, moon, sparkle, cherry, camera, film roll, polaroid.

## Import pipeline (keeps the catalog consistent)

1. Prefer SVG. If you only have PNG, use a transparent PNG at 512 px or larger.
2. Clean SVG with `npx svgo` and set `viewBox` to a square, `width="512" height="512"`.
3. Name it `kebab-case.svg` and put it in `public/assets/stickers/`.
4. Add it to `src/data/stickers/stickers.manifest.json` under a category.
5. Add the creator and license to `ATTRIBUTIONS.md` (and to the in-app credits screen for any CC BY or CC BY-SA item).
6. Check it at 40 px (the panel size) and at 120 px (on a strip).

Rule of thumb: pick CC0, MIT or Apache first. Use CC BY-SA only when no other source has the item, because the share-alike clause reaches modified copies of that artwork.
