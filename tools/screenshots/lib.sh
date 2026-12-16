# Shared settings and helpers for the screenshot scripts. Source it: `. tools/screenshots/lib.sh`.
#
# Everything runs in a throwaway Herdr: its own herdr-core session (HC_SESSION) and its own
# app home (HERDR_APP_HOME), so the window shows only the demo, never your own spaces.

SHOTS=$(cd "$(dirname "${BASH_SOURCE:-$0}")" 2>/dev/null && pwd)
[ -f "$SHOTS/lib.sh" ] || SHOTS=$(pwd)/tools/screenshots
REPO=$(cd "$SHOTS/../.." && pwd)

DEMO=${DEMO:-/tmp/redpen-demo}             # demo repos, worktrees and the app home
DEMO=$(mkdir -p "$DEMO" && cd "$DEMO" && pwd -P)
SETUP_HOME=${SETUP_HOME:-$HOME/.config/herdr-app}   # where the look comes from (layout, my-* mods, themes)
LAYOUT=${LAYOUT:-DEVandro-light}            # falls back to Herdr's `main` if missing in SETUP_HOME
THEME=${THEME:-rose-pine}                   # the theme of the main pictures
RAW=$DEMO/raw                               # raw window shots (3200x2000 on a Retina screen)

export HERDR_APP_HOME=$DEMO/home
export HC_SESSION=redpen-demo
unset HC_TERMINAL_SOCKET HC_TERMINAL_ID     # never talk to the core this shell runs in

say() { printf '\033[1;35m==>\033[0m %s\n' "$*"; }

# herdr-app do, quietly
app() { herdr-app do "$@" >/dev/null; }

# Press keys in the shown Redpen tab, like the keyboard would: `k j j a`.
# A key with no Redpen to take it (an extra escape after a window closed) is skipped, not fatal.
k() { for x in "$@"; do herdr-app do "redpen.key:$x" >/dev/null 2>&1 || echo "  (no Redpen for key $x)"; sleep 0.15; done; }

# A Redpen action by name: `act find_file`, `act help`.
act() { herdr-app do "redpen.$1" >/dev/null; }

# A window that isn't visible (another macOS Space, covered) stops drawing, and `herdr-app shot`
# returns its last frame. Maximizing and restoring forces fresh frames. Slow (about 4 s), so
# `shot` only does it when a frame comes back unchanged.
wake() {
  app window.maximize; sleep 1.2
  herdr-app shot "$DEMO/.wake.png" >/dev/null 2>&1 || true
  app window.maximize; sleep 2
}

LAST_SHOT=""
# shot <name> [settle seconds]: a fresh frame of the window to $RAW/<name>.png. The window is
# frontmost (prepare_input), so a plain shot is fresh; a frame identical to the last one is
# taken for stale and shot again after waking the window.
shot() {
  sleep "${2:-0.6}"
  mkdir -p "$RAW"; rm -f "$RAW/$1.png"
  local sum=""
  for try in 1 2 3; do
    herdr-app shot "$RAW/$1.png" >"$DEMO/.shot.log" 2>&1 || true
    if [ -s "$RAW/$1.png" ]; then
      sum=$(md5 -q "$RAW/$1.png")
      if [ "$sum" != "$LAST_SHOT" ] || [ "$try" = 3 ]; then LAST_SHOT=$sum; echo "  shot $1"; return 0; fi
    fi
    wake
  done
  echo "  FAILED $1: $(cat "$DEMO/.shot.log")" >&2; return 1
}

# The demo window, started from this shell's environment.
start_app() {
  (cd "$DEMO" && nohup herdr-app >"$DEMO/app.log" 2>&1 &)
  for _ in $(seq 1 30); do herdr-app status >/dev/null 2>&1 && { sleep 3; app overlay.close --id frame-welcome || true; return 0; }; sleep 1; done
  echo "the demo window did not start; see $DEMO/app.log" >&2; return 1
}
quit_app() { herdr-app do app.quit >/dev/null 2>&1 || true; sleep 3; }
restart_app() { quit_app; start_app; }

# space_id <name>: the id of a demo space
space_id() { herdr-app ls | python3 -c "import json,sys; print(next(s['id'] for s in json.load(sys.stdin)['spaces'] if s['name']==sys.argv[1]))" "$1"; }

# terminal_in <space name> [app]: the first terminal (running app) in a space
terminal_in() {
  herdr-app ls | python3 -c "
import json,sys
for s in json.load(sys.stdin)['spaces']:
  if s['name']!=sys.argv[1]: continue
  for t in s['tabs']:
    for x in t['terminals']:
      if len(sys.argv)<3 or x.get('app')==sys.argv[2]: print(x['terminal']); sys.exit()" "$@"
}

# ask <terminal> <text>: send a message to an agent once it is idle, and wait for its answer
ask() {
  hc wait "$1" --timeout 600 >/dev/null 2>&1 || true; sleep 3
  for _ in 1 2 3 4 5; do
    hc send "$1" "$2" | grep -q '"started":true' && break; sleep 4
  done
  sleep 5; hc wait "$1" --timeout 600 >/dev/null 2>&1 || true
}

# theme <name> <light|dark>: switch the demo's theme (a light theme needs the light appearance)
theme() {
  python3 - "$2" <<'EOF'
import json, os, sys
p = os.path.join(os.environ["HERDR_APP_HOME"], "settings.json")
d = json.load(open(p)); d["appearance"] = sys.argv[1]; json.dump(d, open(p, "w"), indent=2)
EOF
  app app.theme --name "$1"; sleep 1
}

# notes.py does the note seeding (drafts and reviews)
notes() { python3 "$SHOTS/notes.py" "$@"; }
