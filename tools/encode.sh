#!/bin/sh
# Encode captured frames into the profile's WebP assets.
# usage: tools/encode.sh <capture dir containing light/ and dark/>
set -eu
CAP="$1"
OUT="$(cd "$(dirname "$0")/.." && pwd)/assets"
for theme in light dark; do
  D="$CAP/$theme"
  for name in work orqara more; do
    cwebp -quiet -q 88 -m 6 -sharp_yuv "$D/$name.png" -o "$OUT/$name-$theme.webp"
  done
  img2webp -loop 0 -lossy -q 80 -m 4 -d 140 "$D"/hero/f*.png -o "$OUT/hero-$theme.webp"
  for name in arc voicescript; do
    img2webp -loop 0 -lossy -q 82 -m 4 -d 100 "$D/$name"/f*.png -o "$OUT/$name-$theme.webp"
  done
  # The live sim is noisy to compress, so the lab is encoded at 1250px wide (first 60 frames, 6s).
  S="$(mktemp -d)"; for f in $(ls "$D"/lab/f*.png | head -60); do sips -Z 1250 "$f" --out "$S/$(basename "$f")" >/dev/null; done
  img2webp -loop 0 -lossy -q 66 -m 6 -d 100 "$S"/f*.png -o "$OUT/lab-$theme.webp"; rm -r "$S"
done
ls -la "$OUT"
