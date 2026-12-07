#!/usr/bin/env bash
set -euo pipefail
SOURCE="${1:?Built source directory required}"
DESTINATION="${2:?Destination directory required}"
test -s "$SOURCE/index.html"
test -d "$SOURCE/assets"
mkdir -p "$DESTINATION"
# The release is extracted under umask 077, and Vite copies public/ files with
# those owner-only modes. nginx runs as another user, so make every published
# file world-readable (and directories traversable) or it answers 403.
chmod -R u+rwX,go+rX "$SOURCE"
# Keep old hashed chunks available to already-open clients. Publish HTML last,
# atomically, only after every new asset has been copied successfully.
rsync -a --exclude='/index.html' "$SOURCE/" "$DESTINATION/"
# Also repair files left unreadable by earlier releases. Best effort: a file the
# deploy user cannot touch must not stop the release before HTML is published.
chmod -R u+rwX,go+rX "$DESTINATION" 2>/dev/null || echo "Warning: some published files could not be made readable." >&2
cp "$SOURCE/index.html" "$DESTINATION/.index.html.next"
chmod 644 "$DESTINATION/.index.html.next"
mv -f "$DESTINATION/.index.html.next" "$DESTINATION/index.html"
