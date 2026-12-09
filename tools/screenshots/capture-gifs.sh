# shellcheck shell=bash
# Sourced by 2-capture.sh and compose-gifs.sh. Real input only in the demo window.
# shellcheck disable=SC2034 # Used by the calling scripts.
KEY_COMMENT='Use Redis with a 5-minute TTL instead of a new table.'
MOUSE_COMMENT='Add a confirmation dialog.'

prepare_input() {
  DEMO_PID=$(lsof -nU | awk -v socket="$HERDR_APP_HOME/herdr-app.sock" '$NF == socket {print $2}' | sort -u)
  [[ "$DEMO_PID" =~ ^[0-9]+$ ]] || { echo "Couldn't identify the demo app PID" >&2; return 1; }
  swiftc "$SHOTS/input.swift" -o "$DEMO/input"
  input activate
  sleep 0.6
}

input() { "$DEMO/input" "$DEMO_PID" "$@"; }

# System Events produces native keystrokes, which reach the focused inline textarea.
press() {
  osascript - "$DEMO_PID" "$1" <<'APPLESCRIPT'
on run argv
  set expectedPID to (item 1 of argv) as integer
  set keyText to item 2 of argv
  tell application "System Events"
    set activePID to unix id of (first application process whose frontmost is true)
    if activePID is not expectedPID then error "Demo Herdr is not frontmost"
    if keyText is "enter" then
      key code 36
    else
      keystroke keyText
    end if
  end tell
end run
APPLESCRIPT
}

# Unlike the still shots, don't resize or defocus between frames of a gesture.
grab() {
  sleep "${2:-0.18}"
  herdr-app shot "$1.png" >/dev/null
}

record_typing() {
  local prefix=$1 comment=$2 i index
  for ((i=0; i<${#comment}; i++)); do
    press "${comment:i:1}"
    printf -v index '%03d' "$((i+1))"
    grab "$prefix-$index"
  done
}

mouse_frame() {
  local name=$1
  grab "$RAW/mouse/$name"
  printf '%s %s\n' "$mx" "$my" >"$RAW/mouse/$name.cursor"
}

mouse() {
  mx=$2 my=$3
  input "$@"
}

record_mouse() {
  local x i=0 index mx my
  mkdir -p "$RAW/mouse"
  mouse move 410 325; mouse_frame 01
  mouse move 463 304; mouse_frame 02
  mouse down 463 304
  for x in 480 500 520 545 560; do
    mouse drag "$x" 304
    printf -v index 'drag-%02d' "$((++i))"
    mouse_frame "$index"
  done
  mouse up 560 304; mouse_frame 03
  record_typing "$RAW/mouse/type" "$MOUSE_COMMENT"
  mouse move 598 317; mouse_frame save-01
  mouse move 654 343; mouse_frame save-02
  mouse move 716 368; mouse_frame save-03
  mouse down 716 368; mouse up 716 368; mouse_frame 04
}
