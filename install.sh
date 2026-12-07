#!/bin/sh
# Install Redpen, a Herdr desktop mod for commenting on your agent's last reply.
#
#   curl -fsSL https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.sh | sh
#
# Options (after `sh -s --` when piped):
#   --ref <tag|branch>  install that release (default: main)
#   --key <key>         shortcut to bind (default: cmd-shift-a on macOS, ctrl-shift-a elsewhere)
#   --no-key            don't touch keys.json
#   --uninstall         remove the mod and its shortcut
#
# Run it again to update. Writes only mods/redpen/ in your Herdr home
# (${HERDR_APP_HOME:-~/.config/herdr-app}) and, if the shortcut is free, one
# line in keys.json (backed up first). Never replaces another key.

set -eu

REPO="ECaxala/herdr-redpen"
NAME="redpen"
HOME_DIR=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
REF=main
KEY=
BIND=1
UNINSTALL=0
case $(uname -s) in Darwin) KEY=cmd-shift-a ;; *) KEY=ctrl-shift-a ;; esac

while [ $# -gt 0 ]; do
  case $1 in
    --ref) REF=${2:?--ref needs a value}; shift ;;
    --key) KEY=${2:?--key needs a value}; shift ;;
    --no-key) BIND=0 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,15p' "$0" 2>/dev/null | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

[ -d "$HOME_DIR" ] || { echo "Herdr home not found: $HOME_DIR (start the Herdr app once, or set HERDR_APP_HOME)." >&2; exit 1; }
DEST="$HOME_DIR/mods/$NAME"
KEYS="$HOME_DIR/keys.json"

# keys <add|remove> <key>: edits keys.json's "global" section with python3.
# Adds only when the key is unbound; removes only our own binding.
keys() {
  [ "$BIND" = 1 ] || return 0
  if [ ! -f "$KEYS" ]; then
    echo "keys   no keys.json yet; bind \"$2\": \"mod.open:$NAME\" yourself (or open Redpen from the palette)"
    return 0
  fi
  if ! command -v python3 >/dev/null 2>&1; then
    echo "keys   python3 not found; add \"$2\": \"mod.open:$NAME\" to \"global\" in $KEYS yourself"
    return 0
  fi
  python3 -I - "$KEYS" "$1" "$2" "mod.open:$NAME" <<'PY'
import json, os, shutil, sys, time
path, action, key, value = sys.argv[1:]
with open(path) as f:
    data = json.load(f)
g = data.setdefault("global", {})
if action == "add":
    current = next((s.get(key) for s in data.values() if isinstance(s, dict) and key in s), None)
    if current == value:
        print(f"keys   {key} already opens Redpen"); sys.exit()
    if current is not None:
        print(f"keys   {key} is taken ({current}); bind another with --key, or use the palette"); sys.exit()
    g[key] = value
    msg = f"keys   {key} opens Redpen"
else:
    mine = [k for k, v in g.items() if v == value]
    if not mine:
        sys.exit()
    for k in mine:
        del g[k]
    msg = f"keys   removed {', '.join(mine)}"
shutil.copy2(path, f"{path}.bak-{time.strftime('%Y%m%d-%H%M%S')}")
tmp = path + ".tmp.redpen"
with open(tmp, "w") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
    f.write("\n")
os.replace(tmp, path)
print(msg + " (keys.json backed up)")
PY
}

# Only replace a folder that is Redpen: someone else's mods/redpen stays.
ours() { [ ! -e "$DEST" ] || grep -q "\"homepage\": \"https://github.com/$REPO\"" "$DEST/mod.json" 2>/dev/null; }

if [ "$UNINSTALL" = 1 ]; then
  if [ -d "$DEST" ] && ours; then rm -rf "$DEST"; echo "remove $DEST"; else echo "skip   $DEST (not installed, or not Redpen)"; fi
  keys remove "$KEY"
  exit 0
fi

ours || { echo "$DEST exists and isn't Redpen; move it aside first." >&2; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
if [ -n "${REDPEN_SRC:-}" ]; then
  # Development: install from a local checkout instead of GitHub.
  SRC="$REDPEN_SRC/mods/$NAME"
else
  echo "fetch  $REPO@$REF"
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/$REF" | tar -xz -C "$TMP"
  SRC=$(find "$TMP" -mindepth 3 -maxdepth 3 -type d -path "*/mods/$NAME" | head -1)
fi
[ -n "$SRC" ] || { echo "mods/$NAME not found in $REPO@$REF" >&2; exit 1; }

mkdir -p "$HOME_DIR/mods"
rm -rf "$DEST.new"
cp -R "$SRC" "$DEST.new"
rm -rf "$DEST"
mv "$DEST.new" "$DEST"
echo "copy   $DEST ($(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' "$DEST/mod.json"))"

keys add "$KEY"

if command -v herdr-app >/dev/null 2>&1; then
  herdr-app check "$DEST"
else
  echo "note   herdr-app not on PATH; run: herdr-app check $DEST"
fi
if grep -q "\"$KEY\": \"mod.open:$NAME\"" "$KEYS" 2>/dev/null; then
  echo "Done. Focus an agent and press $KEY, or run \"Redpen\" from the command palette."
else
  echo "Done. Focus an agent and run \"Redpen\" from the command palette."
fi
