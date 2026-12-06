#!/usr/bin/env bash
set -euo pipefail
SOURCE="${1:?Built source directory required}"
DESTINATION="${2:?Destination directory required}"
test -s "$SOURCE/index.html"
test -d "$SOURCE/assets"
mkdir -p "$DESTINATION"
# Keep old hashed chunks available to already-open clients. Publish HTML last,
# atomically, only after every new asset has been copied successfully.
rsync -a --exclude='/index.html' "$SOURCE/" "$DESTINATION/"
cp "$SOURCE/index.html" "$DESTINATION/.index.html.next"
mv -f "$DESTINATION/.index.html.next" "$DESTINATION/index.html"
