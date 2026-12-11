#!/bin/sh
# Install Redpen, a Herdr desktop mod for marking up files and agent replies
# and sending the notes back to an agent.
#
#   curl -fsSL https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.sh | sh
#
# Options (after `sh -s --` when piped):
#   --ref <tag>          install that release (default: the latest)
#   --key <key>          shortcut for agent replies (default: cmd-shift-a on macOS, ctrl-shift-a elsewhere)
#   --files-key <key>    shortcut for files (default: cmd-alt-a on macOS, alt-shift-a in WSL,
#                        ctrl-alt-a elsewhere)
#   --quick-key <key>    shortcut for the quick annotation overlay (default: ctrl-shift-.)
#   --no-key             don't touch keys.json
#   --no-pi              don't install Redpen's Pi extension (installed by default
#                        when Pi is on this machine: it tells Redpen which session
#                        file each Pi process writes)
#   --uninstall          remove the mods, the shortcuts and the Pi extension
#
# Run it again to update. Writes mods/redpen*/ in your Herdr home
# (${HERDR_APP_HOME:-~/.config/herdr-app}) and, if the shortcuts are free, three
# lines in keys.json (backed up first). Never replaces another key.
# REDPEN_SRC=<checkout> installs a local checkout (built with cargo).
# Windows without WSL: use install.ps1 in PowerShell.

set -eu

REPO="ECaxala/herdr-redpen"
HOME_DIR=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
PI_DIR=${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}
REF=
QUICK_KEY=ctrl-shift-.
BIND=1
PI=auto
UNINSTALL=0
case $(uname -s) in
  MINGW*|MSYS*|CYGWIN*)
    echo "This is Windows: install Redpen from PowerShell instead:" >&2
    echo "  irm https://raw.githubusercontent.com/$REPO/main/install.ps1 | iex" >&2
    echo "(With Herdr in WSL, run install.sh in the distro.)" >&2
    exit 1 ;;
  Darwin) KEY=cmd-shift-a FILES_KEY=cmd-alt-a ;;
  *) KEY=ctrl-shift-a FILES_KEY=ctrl-alt-a ;;
esac

while [ $# -gt 0 ]; do
  case $1 in
    --ref) REF=${2:?--ref needs a value}; shift ;;
    --key) KEY=${2:?--key needs a value}; shift ;;
    --files-key) FILES_KEY=${2:?--files-key needs a value}; FILES_KEY_SET=1; shift ;;
    --quick-key) QUICK_KEY=${2:?--quick-key needs a value}; shift ;;
    --no-key) BIND=0 ;;
    --pi) PI=1 ;;
    --no-pi) PI=0 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,23p' "$0" 2>/dev/null | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

# WSL: the Herdr app runs on Windows and keeps its home there
# (%USERPROFILE%\.config\herdr-app); it runs commands, and so the engine, in this
# distro. Used when HERDR_APP_HOME isn't set and there is no Linux Herdr home.
# (REDPEN_OSRELEASE: for the installer's tests.)
WSL=0
if grep -qi microsoft "${REDPEN_OSRELEASE:-/proc/sys/kernel/osrelease}" 2>/dev/null; then
  WSL=1
  # Herdr takes keys on Windows, where ctrl-alt is AltGr.
  [ "${FILES_KEY_SET:-0}" = 1 ] || FILES_KEY=alt-shift-a
  if [ -z "${HERDR_APP_HOME:-}" ] && [ ! -d "$HOME_DIR" ]; then
    cmd=$(command -v cmd.exe 2>/dev/null || echo /mnt/c/Windows/System32/cmd.exe)
    profile=$(cd /mnt/c 2>/dev/null || true; "$cmd" /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r') || profile=
    if [ -n "$profile" ] && win=$(wslpath -u "$profile" 2>/dev/null); then
      HOME_DIR="$win/.config/herdr-app"
    fi
  fi
fi

[ -d "$HOME_DIR" ] || { echo "Herdr home not found: $HOME_DIR (start the Herdr app once, or set HERDR_APP_HOME)." >&2; exit 1; }
KEYS="$HOME_DIR/keys.json"
PI_EXT="$PI_DIR/extensions/redpen-pi.ts"

# keys sync|remove [key mod]…: edits keys.json's "global" section with python3.
# sync binds each free key to its launcher and drops Redpen's other bindings;
# remove drops all of Redpen's. Never touches a key someone else uses.
keys() {
  [ "$BIND" = 1 ] || return 0
  action=$1; shift
  if [ ! -f "$KEYS" ] || ! command -v python3 >/dev/null 2>&1; then
    [ "$action" = sync ] && echo "keys   can't edit $KEYS (missing, or no python3); bind \"$1\": \"mod.open:$2\" and \"$3\": \"mod.open:$4\" yourself"
    return 0
  fi
  python3 -I - "$KEYS" "$action" "$@" <<'PY'
import json, os, shutil, sys, time
path, action, *pairs = sys.argv[1:]
want = {pairs[i]: "mod.open:" + pairs[i + 1] for i in range(0, len(pairs), 2)}
with open(path) as f:
    data = json.load(f)
g = data.setdefault("global", {})
ours = lambda v: isinstance(v, str) and (v == "mod.open:redpen" or v.startswith("mod.open:redpen-"))
notes, changed = [], False
for k in [k for k, v in g.items() if ours(v) and want.get(k) != v]:
    del g[k]; changed = True; notes.append(f"keys   removed {k}")
for key, value in want.items():
    current = next((s.get(key) for s in data.values() if isinstance(s, dict) and key in s), None)
    if current == value:
        notes.append(f"keys   {key} opens {value[9:]}")
    elif current is not None:
        notes.append(f"keys   {key} is taken ({current}); choose another, or use the palette")
    else:
        g[key] = value; changed = True; notes.append(f"keys   {key} opens {value[9:]}")
if changed:
    shutil.copy2(path, f"{path}.bak-{time.strftime('%Y%m%d-%H%M%S')}")
    tmp = path + ".tmp.redpen"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)
    notes.append("keys   keys.json backed up first")
print("\n".join(notes))
PY
}

# A folder is Redpen's when its mod.json names this repo; someone else's stays.
ours() { [ ! -e "$1" ] || grep -q "\"homepage\": \"https://github.com/$REPO\"" "$1/mod.json" 2>/dev/null; }

installed_mods() { for d in "$HOME_DIR"/mods/redpen "$HOME_DIR"/mods/redpen-*; do [ -d "$d" ] && ours "$d" && echo "$d"; done; return 0; }

if [ "$UNINSTALL" = 1 ]; then
  for d in $(installed_mods); do rm -rf "$d"; echo "remove $d"; done
  if [ -f "$PI_EXT" ] && grep -q "redpen" "$PI_EXT"; then rm -f "$PI_EXT"; echo "remove $PI_EXT"; fi
  keys remove
  exit 0
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

if [ -n "${REDPEN_SRC:-}" ]; then
  # Development: a local checkout, built here.
  SRC=$REDPEN_SRC
  command -v cargo >/dev/null 2>&1 || { echo "cargo not found (https://rustup.rs); needed to build $SRC" >&2; exit 1; }
  echo "build  $SRC (cargo build --release)"
  (cd "$SRC" && cargo build --release --quiet)
  BIN="$SRC/target/release/redpen"
else
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) TARGET=aarch64-apple-darwin ;;
    Darwin-x86_64) TARGET=x86_64-apple-darwin ;;
    Linux-x86_64) TARGET=x86_64-unknown-linux-gnu ;;
    Linux-aarch64|Linux-arm64) TARGET=aarch64-unknown-linux-gnu ;;
    *) echo "no Redpen build for $(uname -s) $(uname -m); build from source with REDPEN_SRC" >&2; exit 1 ;;
  esac
  if [ -n "$REF" ]; then URL="https://github.com/$REPO/releases/download/$REF/redpen-$TARGET.tar.gz"
  else URL="https://github.com/$REPO/releases/latest/download/redpen-$TARGET.tar.gz"; fi
  echo "fetch  $URL"
  curl -fsSL "$URL" -o "$TMP/redpen.tar.gz"
  if curl -fsSL "$URL.sha256" -o "$TMP/redpen.tar.gz.sha256" 2>/dev/null; then
    want=$(cut -d' ' -f1 < "$TMP/redpen.tar.gz.sha256")
    if command -v shasum >/dev/null 2>&1; then got=$(shasum -a 256 "$TMP/redpen.tar.gz" | cut -d' ' -f1)
    else got=$(sha256sum "$TMP/redpen.tar.gz" | cut -d' ' -f1); fi
    [ "$want" = "$got" ] || { echo "checksum mismatch for $URL" >&2; exit 1; }
  fi
  mkdir -p "$TMP/bundle"
  tar -xzf "$TMP/redpen.tar.gz" -C "$TMP/bundle"
  SRC="$TMP/bundle"
  BIN="$TMP/bundle/bin/redpen"
fi
[ -x "$BIN" ] || { echo "no redpen binary at $BIN" >&2; exit 1; }

for src in "$SRC"/mods/redpen*; do
  dest="$HOME_DIR/mods/$(basename "$src")"
  ours "$dest" || { echo "$dest exists and isn't Redpen; move it aside first." >&2; exit 1; }
done

mkdir -p "$HOME_DIR/mods"
# Stage outside mods/: Herdr docks any new folder it sees there into the layout.
STAGE="$HOME_DIR/.redpen-install"
rm -rf "$STAGE"
mkdir -p "$STAGE"
for src in "$SRC"/mods/redpen*; do
  dest="$HOME_DIR/mods/$(basename "$src")"
  new="$STAGE/$(basename "$src")"
  cp -RL "$src" "$new"
  if [ "$(basename "$src")" = redpen ]; then
    mkdir -p "$new/bin"
    cp "$BIN" "$new/bin/redpen"
    chmod 755 "$new/bin/redpen"
    # The app runs the binary without a PATH: record where hc and herdr-app are.
    hc_path=$(command -v hc 2>/dev/null || true)
    app_path=$(command -v herdr-app 2>/dev/null || true)
    printf '{\n  "hc": %s,\n  "herdr_app": %s\n}\n' \
      "$( [ -n "$hc_path" ] && printf '"%s"' "$hc_path" || printf null)" \
      "$( [ -n "$app_path" ] && printf '"%s"' "$app_path" || printf null)" > "$new/config.json"
  fi
  rm -rf "$dest"
  mv "$new" "$dest"
  echo "copy   $dest"
done
rmdir "$STAGE" 2>/dev/null || true
# Mods an earlier version had and this one doesn't.
for d in $(installed_mods); do
  [ -e "$SRC/mods/$(basename "$d")" ] || { rm -rf "$d"; echo "remove $d (no longer part of Redpen)"; }
done
echo "engine $("$HOME_DIR/mods/redpen/bin/redpen" --version)"

# 0.1 opened a dialog with mod.open:redpen; 0.2 opens a tab through the launchers.
keys sync "$KEY" redpen-messages "$FILES_KEY" redpen-files "$QUICK_KEY" redpen-quick

# Pi: when it is on this machine (or asked for with --pi), Redpen's extension
# records which session file each Pi process writes, so replies are exact.
if [ "$PI" = auto ]; then
  if command -v pi >/dev/null 2>&1 || [ -d "$PI_DIR" ]; then PI=1; else PI=0; fi
fi
if [ "$PI" = 1 ]; then
  fresh=1; [ -f "$PI_EXT" ] && fresh=0
  mkdir -p "$PI_DIR/extensions"
  cp "$SRC/pi/redpen-pi.ts" "$PI_EXT"
  if [ "$fresh" = 1 ]; then
    echo "pi     $PI_EXT: tells Redpen which session each Pi writes (run /reload in running Pi sessions; --no-pi skips it)"
  else
    echo "pi     $PI_EXT updated"
  fi
fi

if command -v herdr-app >/dev/null 2>&1; then
  for d in $(installed_mods); do herdr-app check "$d"; done
elif [ "$WSL" = 1 ] && command -v herdr-app.exe >/dev/null 2>&1; then
  for d in $(installed_mods); do herdr-app.exe check "$(wslpath -w "$d")"; done
else
  echo "note   herdr-app not on PATH; run: herdr-app check $HOME_DIR/mods/redpen"
fi
echo "Done. $KEY: annotate an agent's replies · $FILES_KEY: annotate files · $QUICK_KEY: quick annotation · or \"Redpen\" in the command palette."
