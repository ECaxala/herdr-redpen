#!/usr/bin/env bash
# 1-setup.sh: build the demo world and open it in a throwaway Herdr window.
#
# Demo repo `lumen` (+ two git worktrees and three small repos), an app home with your look
# (layout, my-* mods, themes from SETUP_HOME), this checkout of Redpen installed, and real agents:
# Claude Code (answers two prompts; the second answer is fixed text, so the notes fit it) and Pi.
# Uses your Claude Code and Pi accounts (a few cents).
set -euo pipefail
. "$(dirname "$0")/lib.sh"

if herdr-app status >/dev/null 2>&1; then
  echo "A demo window is already open (run 4-stop.sh first, or go on with 2-capture.sh)." >&2; exit 1
fi

say "a fresh demo core ($HC_SESSION)"
hc server stop >/dev/null 2>&1 || true
case "$HC_SESSION" in redpen-demo*) rm -rf "$HOME/.local/state/herdr-core/$HC_SESSION" ;; esac

say "demo repos in $DEMO"
rm -rf "$DEMO/lumen" "$DEMO/worktrees" "$DEMO/web-dashboard" "$DEMO/billing-worker" "$DEMO/docs-site" "$DEMO/home" "$RAW"
mkdir -p "$DEMO/lumen"
cp -R "$SHOTS/demo-repo/." "$DEMO/lumen/"
mv "$DEMO/lumen/gitignore" "$DEMO/lumen/.gitignore"
git_q() { git -c user.name=Lumen -c user.email=dev@lumen.example "$@"; }
(cd "$DEMO/lumen" && git init -q -b main && git add -A && git_q commit -qm "Lumen session service")
(cd "$DEMO/lumen" && git worktree add -q -b feat/passkey-signin "$DEMO/worktrees/lumen/feat-passkey-signin" \
                 && git worktree add -q -b fix/refresh-rotation "$DEMO/worktrees/lumen/fix-refresh-rotation")
for r in web-dashboard billing-worker docs-site; do
  mkdir -p "$DEMO/$r" && (cd "$DEMO/$r" && git init -q -b main && git_q commit -q --allow-empty -m init)
done

say "app home $HERDR_APP_HOME"
mkdir -p "$HERDR_APP_HOME"
cat >"$HERDR_APP_HOME/settings.json" <<'EOF'
{ "zoom": 1, "sounds": { "enabled": false }, "telemetry": false, "appearance": "dark" }
EOF
# 1600x1000 points: 3200x2000 pixel shots on a Retina screen
cat >"$HERDR_APP_HOME/window.json" <<'EOF'
{ "state": "windowed", "bounds": [100.0, 60.0, 1600.0, 1000.0] }
EOF
[ -d "$SETUP_HOME/themes" ] && cp -R "$SETUP_HOME/themes" "$HERDR_APP_HOME/"

say "first start (Herdr writes its files)"
start_app
app overlay.close --id frame-welcome || true

if [ -f "$SETUP_HOME/layouts/$LAYOUT.json" ]; then
  say "your look: $LAYOUT"
  cp "$SETUP_HOME/layouts/$LAYOUT.json" "$HERDR_APP_HOME/layouts/"
  for m in $(python3 -c "import json,re,sys; print(' '.join(sorted(set(re.findall(r'\"mod\": *\"(my-[^\"]+)\"', open(sys.argv[1]).read())))))" "$SETUP_HOME/layouts/$LAYOUT.json"); do
    cp -R "$SETUP_HOME/mods/$m" "$HERDR_APP_HOME/mods/"
  done
  sleep 2
  app layout.switch --name "$LAYOUT"
else
  echo "  $SETUP_HOME/layouts/$LAYOUT.json not found: using Herdr's main layout"
fi
theme "$THEME" dark
app layout.resize --id sidebar --px 300 || true
# no Files/Changes buttons in the tab bar (Herdr reads its shared state at start)
quit_app
python3 - <<'PY'
import json, os
p = os.path.join(os.environ["HERDR_APP_HOME"], "shared.json")
d = json.load(open(p)) if os.path.exists(p) else {}
d["workspace.panels"] = []
d["frame.welcomed"] = "skipped"
json.dump(d, open(p, "w"))
PY
start_app

say "install this checkout of Redpen"
(cd "$REPO" && REDPEN_SRC="$REPO" sh install.sh --no-pi | tail -3)
notes files-review

say "spaces and agents"
CLAUDE=$(herdr-app do space.new --name lumen --folder "$DEMO/lumen" --argv '["claude"]' | python3 -c "import json,sys; print(json.load(sys.stdin)['terminal'])")
app space.new --folder "$DEMO/worktrees/lumen/feat-passkey-signin" --focus false
WORKTREE_PI=$(herdr-app do space.new --folder "$DEMO/worktrees/lumen/fix-refresh-rotation" --argv '["pi"]' --focus false | python3 -c "import json,sys; print(json.load(sys.stdin)['terminal'])")
for r in web-dashboard billing-worker docs-site; do app space.new --name $r --folder "$DEMO/$r" --focus false; done
LUMEN=$(space_id lumen)
PI=$(herdr-app do tab.new --space "$LUMEN" --folder "$DEMO/lumen" --argv '["pi"]' --focus false | python3 -c "import json,sys; print(json.load(sys.stdin)['terminal'])")
printf 'CLAUDE=%s\nPI=%s\nWORKTREE_PI=%s\n' "$CLAUDE" "$PI" "$WORKTREE_PI" >"$DEMO/agents.env"

# Claude Code asks whether to trust a new folder
for _ in $(seq 1 20); do
  if hc read "$CLAUDE" --lines 30 | grep -q "trust this folder"; then hc keys "$CLAUDE" down enter >/dev/null; sleep 6; break; fi
  sleep 1
done

say "Claude Code answers (about a minute)"
ask "$CLAUDE" "Look at src/auth/session.ts and src/routes/login.ts. Briefly explain how refresh-token rotation works today in a few short paragraphs. Do not edit files."
ask "$CLAUDE" "Now read docs/plan.md and propose a concrete implementation plan for passkey sign-in. Do not edit files. Answer with exactly the following text, word for word, nothing before or after it:

$(cat "$SHOTS/fixtures/agent-reply.md")"

say "Pi answers"
ask "$PI" "Without editing anything: list three small improvements to worker/src/main.rs as a short Markdown list, each with a one-line rust snippet."

say "ready: run 2-capture.sh"
