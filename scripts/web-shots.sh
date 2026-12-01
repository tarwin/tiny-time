#!/bin/sh
# Screenshots for the web, from scripts/screenshots.sh's PNGs: WebPs at most
# 1600px wide for the guide (guide/public/shots/), and for the microsite the
# same plus full-size ones for its gallery (<name>-full.webp). The microsite
# shows only some, so only the ones it already has are refreshed there.
# Commit both repos.
#
#   sh scripts/web-shots.sh [screenshots dir]
set -e
cd "$(dirname "$0")/.."
IN=${1:-screenshots}
SITE=${MICROSITE:-../tarwin-apps-microsites}
command -v cwebp >/dev/null || { echo "Needs cwebp (brew install webp)." >&2; exit 1; }
OUT="$SITE/tiny-time/shots"
mkdir -p guide/public/shots
for png in "$IN"/*.png; do
  name=$(basename "$png" .png)
  w=$(sips -g pixelWidth "$png" | awk '/pixelWidth/ {print $2}')
  if [ "$w" -gt 1600 ]; then resize="-resize 1600 0"; else resize=""; fi
  cwebp -quiet -q 82 $resize "$png" -o "guide/public/shots/$name.webp" 2>/dev/null
  if [ -f "$OUT/$name.webp" ]; then
    cp "guide/public/shots/$name.webp" "$OUT/$name.webp"
    cwebp -quiet -q 80 "$png" -o "$OUT/$name-full.webp" 2>/dev/null
  fi
done
sips -Z 256 assets/icon.png --out "$SITE/shared/icons/tiny-time.png" >/dev/null
sips -Z 256 assets/icon.png --out guide/public/icon.png >/dev/null
echo "Wrote guide/public/shots/ and refreshed $OUT/."
