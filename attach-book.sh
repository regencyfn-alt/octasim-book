#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: ./attach-book.sh /path/to/\"Causal Geometry Book.html\""
  exit 1
fi

SRC="$1"
if [ ! -f "$SRC" ]; then
  echo "Error: File not found: $SRC"
  exit 1
fi

DEST="$(dirname "$0")/public/index.html"
TAG='<script src="/collab-sync.js" defer></script>'

python3 - "$SRC" "$DEST" "$TAG" << 'PYEOF'
import sys, pathlib

src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
dest = pathlib.Path(sys.argv[2])
tag = sys.argv[3]

if "collab-sync.js" in src:
    out = src
elif "</body>" in src:
    out = src.replace("</body>", f"  {tag}\n</body>", 1)
else:
    out = src + f"\n{tag}\n"

dest.write_text(out, encoding="utf-8")
print(f"Attached '{sys.argv[1]}' -> '{dest}' (original content preserved verbatim).")
PYEOF
