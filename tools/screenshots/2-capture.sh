#!/usr/bin/env bash
# 2-capture.sh: drive the demo window and take every raw shot into $DEMO/raw.
# Needs 1-setup.sh first. Takes about two minutes; the window may flicker (maximize/restore
# forces fresh frames). The last part sends real feedback to Claude Code.
# The GIF part types and clicks in the window: leave the desktop alone. FROM=gifs runs only that part.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
. "$SHOTS/capture-gifs.sh"
herdr-app status >/dev/null 2>&1 || { echo "no demo window: run 1-setup.sh" >&2; exit 1; }
prepare_input

LUMEN=$(space_id lumen)
. "$DEMO/agents.env"                          # CLAUDE, PI, WORKTREE_PI from 1-setup.sh
top() { k k k k k k k k k k k k; }            # cursor to the first block

# FROM=gifs skips the stills (they need no desktop) and records only the two GIFs.
if [ "${FROM:-}" != gifs ]; then
say "replies"
app space.select --id "$LUMEN"
app mod.open --name redpen-messages; sleep 3
k 3; top; k a; sleep 1                        # Redpen writes the reply's draft ...
notes reply all; k r; sleep 2                 # ... which gets the fixture's notes
top
shot replies
k t;  shot picker;  k escape
k j j j j j j v w w w w w w w; shot select
k c;  shot composer; k escape; k escape

say "quick annotation (over Claude's pane)"
app tab.select --index 1; sleep 1
app pane.focus --terminal "$CLAUDE"; sleep 0.5
app mod.open --name redpen-quick; sleep 3
k j; shot quick-pick
k enter; sleep 1.5; k k k k k k k k k k k k; k j j j j a j j c; sleep 1
shot quick 1.5
k escape; k escape; k escape; sleep 0.5
app mod.open --name redpen-messages; sleep 2

say "hero (with an agent at work in a worktree)"
top
if [ -n "$WORKTREE_PI" ]; then
  hc send "$WORKTREE_PI" "In src/auth/session.ts, implement refresh-token family revocation: add a familyId to Session, revoke the whole family on reuse, and add vitest tests. Keep the change small." >/dev/null
fi
sleep 6
shot hero 0

say "files"
app mod.open --name redpen-files; sleep 3
app pane.go --direction left; sleep 0.5
k g g j l j l j l; sleep 1.5                  # src > auth > session.ts, opened
shot code

say "themes"
for t in tokyo-night:dark catppuccin-mocha:dark catppuccin-latte:light rose-pine-dawn:light tokyo-night-day:light; do
  theme "${t%%:*}" "${t##*:}"; shot "theme-${t%%:*}" 1.5
done
theme "$THEME" dark

say "more of files"
act find_file; shot finder; k escape
app pane.go --direction left; sleep 0.5
k g g l j l; sleep 1.5                        # docs > plan.md
shot plan
k o; shot source; k o

fi

say "mouse flow (gif frames)"
input activate; sleep 0.6
record_mouse

say "keyboard flow (gif frames); this sends real feedback to Claude Code"
mkdir -p "$RAW/gif"
frame() { shot "gif-$1" "${2:-0.5}" && mv "$RAW/gif-$1.png" "$RAW/gif/$1.png"; }
app tab.select --index 1; sleep 1
frame 01
app mod.open --name redpen-messages; sleep 2
notes reply none; k r; sleep 1.5; top
frame 02
k j j j j;                frame 03
k c;                      frame 04
input activate; sleep 0.6
record_typing "$RAW/gif/type" "$KEY_COMMENT"
press enter;              frame 05
k j d;                    frame 06
k k k k a;                frame 07
k t;                      frame 08
k escape; sleep 0.3
k S;                      frame 09 1.5
sleep 5
hc wait "$CLAUDE" --timeout 300 >/dev/null 2>&1 || true
app tab.select --index 1; sleep 1
frame 10

say "raw shots in $RAW: run 3-compose.sh"
