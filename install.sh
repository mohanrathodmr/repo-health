#!/usr/bin/env sh
# RepoHealth CLI installer — copies the single-file Python CLI onto your PATH.
# No pip, no dependencies: Python 3.10+ standard library only.
# Usage: ./install.sh [install-dir]   (default: ~/.local/bin)
set -eu

INSTALL_DIR="${1:-$HOME/.local/bin}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SOURCE="$SCRIPT_DIR/cli/repohealth.py"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 not found. Install Python 3.10 or newer first." >&2
  exit 1
fi
if [ ! -f "$SOURCE" ]; then
  echo "Error: $SOURCE not found. Run this script from the repo root." >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR"
cp "$SOURCE" "$INSTALL_DIR/repohealth"
chmod +x "$INSTALL_DIR/repohealth"
echo "Installed: $INSTALL_DIR/repohealth"

case ":$PATH:" in
  *":$INSTALL_DIR:"*) echo "Try it: repohealth facebook/react" ;;
  *) echo "Note: $INSTALL_DIR is not on your PATH. Add it, or run:"
     echo "  $INSTALL_DIR/repohealth facebook/react" ;;
esac
