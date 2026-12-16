#!/bin/bash
# Generate the six booth-style sample portraits used by every preview.
# Raw PNGs go to work/samples-raw; make_samples.mjs resizes them into the project.
# Usage: bash make_samples.sh <output dir>
set -u
out="$1"
mkdir -p "$out"
gen() {
  name="$1"; backdrop="$2"; person="$3"
  if [ -s "$out/$name.png" ]; then echo "skip $name"; return; fi
  z-ai image -s 1152x864 -o "$out/$name.png" -p "Photo booth snapshot, waist-up, of ${person}, centred in the frame and facing the camera with a relaxed smile, plain solid ${backdrop} backdrop, bright even frontal flash lighting, casual Korean photo booth style, sharp focus, realistic photograph, head in the upper half of the frame, no text, no watermark, no props" 2>&1 | tail -2
  ls -la "$out/$name.png" 2>/dev/null | awk '{print $5, $9}'
}
gen sample-1 "soft blush pink" "a woman in her twenties with long dark hair and a cream cardigan"
gen sample-2 "pale blue" "a man in his twenties with short black hair and a white t-shirt"
gen sample-3 "pale mint green" "a woman in her twenties with a short bob and round glasses, wearing a denim jacket"
gen sample-4 "warm pale yellow" "a man in his thirties with wavy hair and a light blue shirt"
gen sample-5 "lavender" "a woman in her thirties with hair tied back, wearing a striped top"
gen sample-6 "cream white" "a young man with a bucket hat and a grey hoodie"
echo DONE
