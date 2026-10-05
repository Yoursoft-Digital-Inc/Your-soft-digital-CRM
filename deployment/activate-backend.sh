#!/usr/bin/env bash
set -euo pipefail

SOURCE="${1:?Built backend directory is required}"
LIVE="${2:?Live backend directory is required}"
HEALTH_URL="${3:?Database health URL is required}"
RELEASE="${4:?Release commit is required}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
[[ "$RELEASE" =~ ^[a-f0-9]{40}$ ]]
for required in "$SOURCE/.env" "$LIVE/.env" "$SOURCE/dist.next/backend/src/server.js" "$SOURCE/node_modules/.prisma/client/index.js" "$LIVE/dist/backend/src/server.js" "$LIVE/node_modules/.prisma/client/index.js"; do
  test -f "$required" || { echo "Required release artifact is missing." >&2; exit 1; }
done
test "$SOURCE" != "$LIVE"
BACKUP="$(mktemp -d "$LIVE/.rollback.XXXXXX")"
chmod 700 "$BACKUP"
STOPPED=0
COMPLETED=0
rollback() {
  result=$?
  if [ "$COMPLETED" -ne 1 ] && [ "$STOPPED" -eq 1 ]; then
    echo "Activation failed; restoring the previous code and dependencies. Additive migrations remain applied." >&2
    pm2 stop zodo-crm-api || true
    for part in dist node_modules .env; do
      if [ -e "$BACKUP/$part" ]; then
        if [ -e "$LIVE/$part" ]; then mv "$LIVE/$part" "$BACKUP/failed-$part"; fi
        mv "$BACKUP/$part" "$LIVE/$part"
      fi
    done
    if pm2 restart zodo-crm-api; then
      node "$SCRIPT_DIR/verify-readiness.cjs" "$HEALTH_URL" || echo "CRITICAL: restored API readiness also failed; manual intervention required." >&2
    else
      echo "CRITICAL: restored API could not restart; manual intervention required." >&2
    fi
  fi
  exit "$result"
}
trap rollback EXIT
pm2 stop zodo-crm-api
STOPPED=1
mv "$LIVE/dist" "$BACKUP/dist"
mv "$LIVE/node_modules" "$BACKUP/node_modules"
mv "$LIVE/.env" "$BACKUP/.env"
mv "$SOURCE/node_modules" "$LIVE/node_modules"
mv "$SOURCE/dist.next" "$LIVE/dist"
mv "$SOURCE/.env" "$LIVE/.env"
chmod 600 "$LIVE/.env"
cd "$LIVE"
pm2 restart zodo-crm-api
node "$SCRIPT_DIR/verify-readiness.cjs" "$HEALTH_URL" "$RELEASE"
node scripts/verify-admin-workspaces.cjs
COMPLETED=1
echo "API activation verified; rollback artifacts retained at $BACKUP"
