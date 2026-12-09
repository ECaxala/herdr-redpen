#!/usr/bin/env bash
# 4-stop.sh: close the demo window and stop its herdr-core (ends the demo agents).
# Add --clean to delete $DEMO as well.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
quit_app
hc server stop >/dev/null 2>&1 && echo "demo core stopped"
[ "${1:-}" = --clean ] && rm -rf "$DEMO" && echo "removed $DEMO"
exit 0
