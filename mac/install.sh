#!/bin/sh
# Slate Launcher für macOS installieren.
# Aufruf:  curl -fsSL https://slateclient.pro/mac/install.sh | sh
set -eu

URL="https://github.com/ansgorSW/SlateClient/releases/latest/download/Slate-Launcher-mac.app.tar.gz"
APP="Slate Launcher.app"

say() { printf '\033[1;35m==>\033[0m %s\n' "$1"; }
fail() { printf '\033[1;31mFehler:\033[0m %s\n' "$1" >&2; exit 1; }

[ "$(uname -s)" = "Darwin" ] || fail "Dieses Skript ist nur für macOS."
major=$(sw_vers -productVersion | cut -d. -f1)
[ "$major" -ge 11 ] || fail "Slate braucht mindestens macOS 11 (Big Sur)."

# Nach /Programme installieren, sonst (ohne Schreibrechte) nach ~/Programme.
DEST="/Applications"
if [ ! -w "$DEST" ]; then
  DEST="$HOME/Applications"
  mkdir -p "$DEST"
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

say "Lade Slate Launcher herunter …"
curl -fL --progress-bar "$URL" -o "$TMP/slate.tar.gz" || fail "Download fehlgeschlagen. Prüfe deine Internetverbindung."

say "Entpacke …"
tar -xzf "$TMP/slate.tar.gz" -C "$TMP" || fail "Archiv ist beschädigt."
[ -d "$TMP/$APP" ] || fail "Im Archiv fehlt „$APP“."

if [ -d "$DEST/$APP" ]; then
  say "Ersetze vorhandene Version …"
  pkill -f "$DEST/$APP/Contents/MacOS/" 2>/dev/null || true
  rm -rf "$DEST/$APP"
fi
mv "$TMP/$APP" "$DEST/"

say "Fertig! Slate Launcher liegt in $DEST."
open "$DEST/$APP" || true
