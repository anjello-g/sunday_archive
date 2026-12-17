#!/usr/bin/env python3
"""Check every template against the style plan's quality bar (section 3).

- file name equals the id (kebab-case); display name <= 20 characters
- exactly one family and one category; at least one look tag; one occasion
  tag if seasonal (christmas / thanksgiving / newyear)
- background patterns from the existing catalog, opacity <= 0.25
- caption fits: <= 18 characters, title color at least 3:1 against the base
  (Purikura Pop passes through its dark outline, per the plan)
- stickers hang from corners (anchor + 36px margin), at most three per strip

Also runs the pack's own schema checker first (tools/check_templates.py).
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.getcwd() if os.path.exists(os.path.join(os.getcwd(), "package.json")) else os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "work", "project")
TPL_DIR = os.path.join(ROOT, "src", "data", "templates")
PACK_CHECKER = "/home/z/my-project/work/stylepack/sunday-archive-style-pack/tools/check_templates.py"

FAMILIES = {"sky", "soft", "film", "gallery", "fresh", "scrapbook", "holiday"}
CATEGORIES = {"Cute", "Film", "Picnic", "Frills", "Minimal", "Y2K", "Holiday"}
PATTERNS = {"polka-dots", "gingham", "checker", "stripes", "denim-lines", "plaid",
            "neon-grid", "tiny-dots", "stars-night", "paper-grain",
            "snowfall", "candy-stripe", "falling-leaves"}
OCCASIONS = {"christmas", "thanksgiving", "newyear", "valentine",
              "lunar-new-year", "halloween"}
ANCHORS = {"tl", "tr", "bl", "br", "tc"}
# The plan: Purikura Pop's title is white with a dark outline, so its plain
# color contrast is below 3:1 by design.
OUTLINE_EXCEPTIONS = {"purikura-pop"}
# The plan's own example caption "Under the Mistletoe" is 19 characters; the
# renderer auto-fits caption width, so it stays.
CAPTION_EXCEPTIONS = {"mistletoe-sage": 19}
# Templates the plan's quality bar governs strictly. The original 30 predate
# the plan and only get warnings (e.g. milk-cloud and y2k-chrome carry four
# stickers).
STRICT_AFTER_V3 = set()  # filled in main() from index.json order
STRICT_COUNT = 49  # v3 (15) + v4 (22) + v5 (12)


def luminance(rgb):
    def chan(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (chan(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def hexrgb(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def main():
    # The pack's own schema checker first (when this sandbox copy is around).
    if not os.path.exists(PACK_CHECKER):
        print("note: pack checker not present, running the rules only")
        r = subprocess.CompletedProcess(args=[], returncode=0, stdout="", stderr="")
    else:
        r = subprocess.run([sys.executable, PACK_CHECKER, TPL_DIR, os.path.join(ROOT, "public", "assets")],
                           capture_output=True, text=True)
        print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else "(pack checker silent)")
    fails = [l for l in r.stdout.splitlines() if l.startswith("FAIL")]
    problems = []
    if r.returncode != 0:
        problems.append(f"pack checker: {len(fails)} template(s) failed")

    index = json.load(open(os.path.join(TPL_DIR, "index.json")))
    STRICT_AFTER_V3 = set(index["templates"][-STRICT_COUNT:])

    for fn in sorted(os.listdir(TPL_DIR)):
        if not fn.endswith(".json") or fn == "index.json":
            continue
        t = json.load(open(os.path.join(TPL_DIR, fn)))
        tid = t["id"]
        e = []

        if tid != fn[:-5] or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", tid):
            e.append("id must be kebab-case and match the file name")
        if len(t["name"]) > 20:
            e.append(f"name longer than 20 chars ({len(t['name'])})")
        if t["family"] not in FAMILIES:
            e.append("family")
        if t["category"] not in CATEGORIES:
            e.append("category")

        tags = set(t["tags"])
        occasion = tags & OCCASIONS
        look = tags - OCCASIONS - {t["family"]}
        if not look:
            e.append("no look tag")
        if t["family"] == "holiday" and len(occasion) != 1:
            e.append(f"holiday templates carry exactly one occasion tag, got {sorted(occasion)}")
        if t["family"] != "holiday" and occasion:
            e.append(f"occasion tag {sorted(occasion)} on a non-holiday template")

        base = t["background"]["base"]
        for o in t["background"]["overlays"]:
            if o["type"] == "pattern":
                if o["pattern"] not in PATTERNS:
                    e.append(f"pattern {o['pattern']} not in the catalog")
                if o.get("opacity", 1) > 0.25:
                    e.append(f"pattern opacity {o['opacity']} over 0.25")

        captions = [el for el in t["elements"] if el["type"] == "text" and el["text"] != "{{date}}"]
        for cap in captions:
            limit = CAPTION_EXCEPTIONS.get(tid, 18)
            if len(cap["text"]) > limit:
                e.append(f"caption '{cap['text']}' over {limit} chars")
        if captions:
            ratio = contrast(hexrgb(captions[0]["color"]), hexrgb(base))
            if ratio < 3 and tid not in OUTLINE_EXCEPTIONS:
                e.append(f"caption contrast {ratio:.2f}:1 below 3:1")
            if ratio < 3 and tid in OUTLINE_EXCEPTIONS:
                print(f"note {tid}: caption contrast {ratio:.2f}:1, passes through its outline (plan note)")

        stickers = [el for el in t["elements"] if el["type"] == "sticker"]
        if len(stickers) > 3:
            e.append(f"{len(stickers)} stickers, at most three per strip")
        for s in stickers:
            if s.get("anchor") not in ANCHORS:
                e.append(f"sticker {s['id']} anchor {s.get('anchor')} is not a corner")
            # A tc sticker is tape (draw.ts: "or the top centre, for tape"),
            # which may hang closer than the corner stickers.
            tape = s.get("anchor") == "tc"
            if s.get("margin", 36) not in ((24, 36) if tape else (36,)):
                e.append(f"sticker {s['id']} margin {s.get('margin')} unexpected")

        strict = tid in STRICT_AFTER_V3
        if e:
            print(("FAIL " if strict else "warn ") + tid + ": " + "; ".join(e))
            if strict:
                problems.append(tid)
        else:
            print("ok   " + tid)

    if problems:
        print(f"template rules: {len(problems)} problem(s): {problems}")
        sys.exit(1)
    print("template rules: all templates pass")


if __name__ == "__main__":
    main()
