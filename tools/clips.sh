#!/bin/bash
# Lay a recorded clip over its captured section and encode the README's GIF.
# usage: tools/clips.sh <capture dir with light/ and dark/> <section> <clip.mp4> [fps] [dither]
set -euo pipefail
CAP="$1"; NAME="$2"; CLIP="$3"; FPS="${4:-10}"; DITHER="${5:-none}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/assets"
for theme in light dark; do
  D="$CAP/$theme"
  # The clip's box, relative to the section image.
  read -r X Y W H < <(node -e '
    const s = JSON.parse(require("fs").readFileSync(process.argv[1])).find((x) => x.name === process.argv[2]);
    console.log(s.clip.x, s.clip.y - s.y0, s.clip.w, s.clip.h)' "$D/segments.json" "$NAME")
  # A rounded mask matches the page's 12px corners.
  R=12
  MASK="geq=lum='255*lte(hypot(max(max($R-X,X-(W-1-$R)),0),max(max($R-Y,Y-(H-1-$R)),0)),$R+0.5)'"
  ffmpeg -v error -y -loop 1 -i "$D/$NAME.png" -i "$CLIP" -filter_complex "
    color=black:s=${W}x${H}:d=0.04,format=gray,$MASK,loop=-1:1[m];
    [1]fps=$FPS,scale=$W:$H:flags=lanczos,format=rgba[c];
    [c][m]alphamerge=shortest=1[cm];
    [0]fps=$FPS,format=rgba[bg];
    [bg][cm]overlay=$X:$Y:shortest=1,format=rgb24,split[a][b];
    [a]palettegen=max_colors=256:stats_mode=full[p];
    [b][p]paletteuse=dither=$DITHER:diff_mode=rectangle" -loop 0 "$OUT/$NAME-$theme.gif"
done
ls -la "$OUT/$NAME"-*.gif
