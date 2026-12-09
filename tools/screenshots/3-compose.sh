#!/usr/bin/env bash
# 3-compose.sh: turn the raw shots into the README's pictures.
#   assets/hero.jpg      the window, slightly tilted, on a Rosé Pine backdrop
#   assets/files.jpg     files mode, tilted the other way
#   assets/sections.jpg  six cropped parts with titles
#   assets/themes.jpg    the code view in six themes
#   assets/flow.gif      the flow with captions
#   preview.png          the flat window (herdr.dev's preview)
# Needs ImageMagick 7 (`magick`) and ffmpeg. Crops are in units of a 2000-wide copy of the shot
# (the sidebar is 300 points wide; move the x values if yours differs).
set -euo pipefail
. "$(dirname "$0")/lib.sh"
OUT=$REPO/assets; T=$DEMO/compose; mkdir -p "$OUT" "$T"
FONT=${FONT:-/System/Library/Fonts/SFNS.ttf}
BG1='#2e2a47'; BG2='#100f19'; CARD='#1f1d2e'; INK='#e0def4'; SUB='#908caa'; BASE='#191724'
for f in replies picker select composer code plan source finder hero; do
  [ -f "$RAW/$f.png" ] || { echo "missing $RAW/$f.png: run 2-capture.sh" >&2; exit 1; }
done
SCALE=$(python3 -c "import subprocess,sys; w=int(subprocess.check_output(['magick','identify','-format','%w',sys.argv[1]])); print(w/2000)" "$RAW/hero.png")

# rounded <in> <out> <width> <radius>: resize, round the corners, a faint light edge
rounded() {
  magick "$1" -resize "$3"x "$T/_a.png"
  local h; h=$(magick identify -format %h "$T/_a.png")
  magick -size "$3x$h" xc:black -fill white -draw "roundrectangle 0,0,$(($3-1)),$((h-1)),$4,$4" "$T/_m.png"
  magick "$T/_a.png" "$T/_m.png" -alpha off -compose CopyOpacity -composite \
    -fill none -stroke '#ffffff30' -strokewidth 2 -draw "roundrectangle 1,1,$(($3-2)),$((h-2)),$4,$4" "$2"
}

# tilted <in> <out> <perspective points>: the window in 3D on the backdrop
tilted() {
  rounded "$1" "$T/_r.png" 2400 24
  local h; h=$(magick identify -format %h "$T/_r.png")
  magick "$T/_r.png" -virtual-pixel transparent -background none -distort Perspective "$(eval echo "$3")" "$T/_p.png"
  magick "$T/_p.png" \( +clone -background black -shadow 75x45+0+45 \) +swap -background none -layers merge +repage "$T/_s.png"
  magick -size 2800x1850 radial-gradient:"$BG1"-"$BG2" "$T/_bg.png"
  magick "$T/_bg.png" "$T/_s.png" -gravity center -composite -quality 90 "$2"
}

say "hero, files"
W=2400
tilted "$RAW/hero.png" "$OUT/hero.jpg" '0,0 70,60  $W,0 $((W-40)),0  0,$h 50,$((h-40))  $W,$h $((W-20)),$h'
tilted "$RAW/code.png" "$OUT/files.jpg" '0,0 40,0  $W,0 $((W-70)),60  0,$h 20,$h  $W,$h $((W-50)),$((h-40))'
magick "$RAW/hero.png" -resize 1600x "$REPO/preview.png"

say "sections"
# tile <shot> <x> <y> <w> <h> <title> <subtitle> <out>   (2000-wide units)
tile() {
  local px py pw ph th=$((1200*$5/$4))
  px=$(python3 -c "print(int($2*$SCALE))"); py=$(python3 -c "print(int($3*$SCALE))")
  pw=$(python3 -c "print(int($4*$SCALE))"); ph=$(python3 -c "print(int($5*$SCALE))")
  magick "$RAW/$1.png" -crop "${pw}x${ph}+${px}+${py}" +repage -resize "1200x${th}!" "$T/_c.png"
  rounded "$T/_c.png" "$T/_r.png" 1200 16
  local cw=1280 ch=$((th+190))
  magick -size ${cw}x${ch} xc:"$CARD" \
    \( -size ${cw}x${ch} xc:black -fill white -draw "roundrectangle 0,0,$((cw-1)),$((ch-1)),28,28" \) -alpha off -compose CopyOpacity -composite \
    -compose over -font "$FONT" -fill "$INK" -pointsize 40 -annotate +40+72 "$6" \
    -fill "$SUB" -pointsize 27 -annotate +40+120 "$7" \
    "$T/_r.png" -geometry +40+150 -composite -background "$BASE" -flatten "$8"
}
tile replies  678 190 900 640 "Mark up an agent's reply"     "Comment, looks good or delete, right on the passage"        "$T/t1.png"
tile select   678 150 900 640 "Select, then pick a mark"     "Mouse or vim keys: v, V, w, e, \$, then c, a or d"          "$T/t2.png"
tile composer 678 520 900 640 "Write the comment inline"     "Grows as you type · Enter saves · Shift+Enter new line"     "$T/t3.png"
tile code     666 150 900 640 "Review code line by line"     "Syntax colours for ~200 languages, notes under their lines" "$T/t4.png"
tile source   666 150 900 640 "Markdown: preview or source"  "Press o: the same notes show in both views"                "$T/t5.png"
tile picker   678 100 900 640 "Send to any agent"            "Or copy the numbered feedback to the clipboard"            "$T/t6.png"
magick \( "$T/t1.png" "$T/t2.png" -background "$BASE" -splice 40x0 +append \) \
       \( "$T/t3.png" "$T/t4.png" -background "$BASE" -splice 40x0 +append \) \
       \( "$T/t5.png" "$T/t6.png" -background "$BASE" -splice 40x0 +append \) \
       -background "$BASE" -splice 0x40 -append -bordercolor "$BASE" -border 40x0 -gravity south -splice 0x40 \
       -resize 2000x -quality 90 "$OUT/sections.jpg"

say "themes"
i=0
for t in "code:Rosé Pine" "theme-tokyo-night:Tokyo Night" "theme-catppuccin-mocha:Catppuccin Mocha" \
         "theme-catppuccin-latte:Catppuccin Latte" "theme-rose-pine-dawn:Rosé Pine Dawn" "theme-tokyo-night-day:Tokyo Night Day"; do
  i=$((i+1)); f=${t%%:*}; name=${t#*:}
  rounded "$RAW/$f.png" "$T/_r.png" 1200 18
  magick "$T/_r.png" \( +clone -background black -shadow 60x20+0+14 \) +swap -background none -layers merge +repage "$T/_s.png"
  magick -size 1300x900 xc:"$BASE" "$T/_s.png" -gravity north -geometry +0+20 -composite \
    -font "$FONT" -fill "$INK" -pointsize 36 -gravity south -annotate +0+28 "$name" +repage "$T/th$i.png"
done
magick "$T/th1.png" "$T/th2.png" "$T/th3.png" +append "$T/row1.png"
magick "$T/th4.png" "$T/th5.png" "$T/th6.png" +append "$T/row2.png"
magick "$T/row1.png" "$T/row2.png" -append -resize 2000x -quality 90 "$OUT/themes.jpg"

say "flow.gif"
G=$RAW/gif; : >"$T/list.txt"
cap() {
  magick "$G/$1.png" -resize 1280x800! \( -size 1280x800 xc:none -fill '#0b0a12e6' -draw "roundrectangle 240,716,1040,776,30,30" \) -composite \
    -font "$FONT" -fill "$INK" -pointsize 26 -gravity south -annotate +0+38 "$2" "$T/c_$1.png"
  printf "file '%s'\nduration %s\n" "$T/c_$1.png" "$3" >>"$T/list.txt"
}
cap 01 "Your agent wrote a plan. You disagree with parts of it." 2.6
cap 02 "⌘⇧A opens Redpen on the agent's newest reply." 2.4
cap 03 "Move block by block with j / k." 1.8
cap 04 "c opens a comment right under the passage." 2.2
cap 05 "Your note stays next to the text it's about." 2.2
cap 06 "d marks a passage to delete." 1.8
cap 07 "a marks what looks good." 1.8
cap 08 "t picks who gets it: any agent, or the clipboard." 2.4
cap 09 "S sends every note as one numbered message." 2.4
cap 10 "The agent revises the plan. Nothing retyped." 3.2
printf "file '%s'\n" "$T/c_10.png" >>"$T/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$T/list.txt" \
  -vf "fps=10,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a" \
  -loop 0 "$OUT/flow.gif"

ls -la "$OUT" "$REPO/preview.png"
