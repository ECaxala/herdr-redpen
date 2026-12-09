#!/usr/bin/env bash
# Build just the two README GIFs from the raw captures.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
. "$SHOTS/capture-gifs.sh"
OUT=$REPO/assets; T=$DEMO/compose/gifs; mkdir -p "$OUT" "$T"
FONT=${FONT:-/System/Library/Fonts/SFNS.ttf}

sequence() {
  G=$RAW/$1; name=$2
  : >"$T/list.txt"
}

cap() {
  local id=$1 caption=$2 duration=$3 x y cursor out
  local -a framing=()
  out=$T/$name-$id.png
  if [ "$name" = mouse ]; then
    cursor=$G/$id.cursor
    if [[ "$id" == type-* ]]; then cursor=$G/03.cursor; fi
    read -r x y <"$cursor"
    # Herdr's screenshot has no OS cursor. Draw it at the recorded input position.
    framing=( -stroke '#15131c' -strokewidth 1.7 -fill white -draw
      "translate $((x*6/5)),$((y*6/5)) polygon 0,0 0,18 4,14 8,22 12,20 8,12 14,12"
      -crop 972x690+228+36 +repage )
  fi
  magick "$G/$id.png" -resize 1200x750! ${framing[@]+"${framing[@]}"} \
    -background '#191724' -gravity south -splice 0x56 \
    -font "$FONT" -stroke none -fill '#e0def4' -pointsize 23 -gravity south -annotate +0+15 "$caption" "$out"
  printf "file '%s'\nduration %s\n" "$out" "$duration" >>"$T/list.txt"
  last=$out
}

typing() {
  local comment=$1 caption=$2 i index hold
  for ((i=1; i<=${#comment}; i++)); do
    printf -v index '%03d' "$i"
    hold=0.1
    if [ "$i" = "${#comment}" ]; then hold=0.9; fi
    cap "type-$index" "$caption" "$hold"
  done
}

encode() {
  printf "file '%s'\n" "$last" >>"$T/list.txt"
  ffmpeg -y -loglevel error -f concat -safe 0 -i "$T/list.txt" \
    -vf 'fps=10,split[a][b];[a]palettegen=max_colors=256[p];[b][p]paletteuse=dither=sierra2_4a' \
    -loop 0 "$T/$name.gif"
  mv "$T/$name.gif" "$OUT/$name.gif"
}

say 'flow.gif'
sequence gif flow
cap 01 'Your agent wrote a plan. You want to change a few things.' 2.5
cap 02 '⌘⇧A opens Redpen on the reply.' 2.0
cap 03 'Move block by block with j / k.' 1.5
cap 04 'c opens a comment right under the passage.' 1.5
typing "$KEY_COMMENT" 'Type the comment inline, then press Enter to save.'
cap 05 'Your note stays next to the text it is about.' 1.9
cap 06 'd marks a passage to delete.' 1.6
cap 07 'a marks what looks good.' 1.6
cap 08 't picks who gets it: any agent, or the clipboard.' 2.0
cap 09 'S sends every note as one numbered message.' 2.4
cap 10 'The agent revises the plan.' 3.2
encode

say 'mouse.gif'
sequence mouse mouse
cap 01 'Open a Markdown file in Redpen.' 1.7
cap 02 'Drag across the words you want to comment on.' 0.6
for i in 01 02 03 04 05; do
  cap "drag-$i" 'Drag across the words you want to comment on.' 0.2
done
cap 03 'Release to open the inline comment editor.' 1.5
typing "$MOUSE_COMMENT" 'Type a comment on the selected text.'
for i in 01 02 03; do
  cap "save-$i" 'Click Add to save the comment.' 0.3
done
cap 04 'The comment appears under the selection and in Notes.' 2.8
encode
