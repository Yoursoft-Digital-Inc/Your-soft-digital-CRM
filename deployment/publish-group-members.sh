#!/usr/bin/env bash
# Publish only the reviewed group API modules, preserving unrelated server files.
set -euo pipefail

STAGE="${1:?staging directory required}"
RELEASE_SHA="${2:?release commit required}"
DTO_SHA="${3:?DTO digest required}"
CONTROLLER_SHA="${4:?controller digest required}"
[[ "$STAGE" =~ ^/tmp/zodo-group-release\.[a-zA-Z0-9]+$ ]]
[[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]]
[[ "$DTO_SHA" =~ ^[a-f0-9]{64}$ ]]
[[ "$CONTROLLER_SHA" =~ ^[a-f0-9]{64}$ ]]
test -d "$STAGE" && test ! -L "$STAGE"

LIVE=/var/www/zodo-crm/backend
MODULE_DIR="$LIVE/dist/backend/src/modules/groups"
test -f "$MODULE_DIR/groups.dto.js" && test ! -L "$MODULE_DIR/groups.dto.js"
test -f "$MODULE_DIR/groups.controller.js" && test ! -L "$MODULE_DIR/groups.controller.js"
printf '%s  %s\n' "$DTO_SHA" "$STAGE/groups.dto.js" "$CONTROLLER_SHA" "$STAGE/groups.controller.js" | sha256sum --check --status

exec 9>/tmp/zodo-roofing-deploy.lock
flock -w 900 9
BACKUP="$(mktemp -d "$LIVE/.group-rollback.XXXXXX")"
chmod 700 "$BACKUP"
cp -p "$MODULE_DIR/groups.dto.js" "$BACKUP/groups.dto.js"
cp -p "$MODULE_DIR/groups.controller.js" "$BACKUP/groups.controller.js"

CHANGED=0
restore_on_failure() {
  status=$?
  if [ "$status" -ne 0 ] && [ "$CHANGED" -eq 1 ]; then
    echo 'Group API patch failed; restoring the previous modules.' >&2
    cp -p "$BACKUP/groups.dto.js" "$MODULE_DIR/groups.dto.js"
    cp -p "$BACKUP/groups.controller.js" "$MODULE_DIR/groups.controller.js"
    pm2 restart zodo-crm-api || true
    node /var/www/zodo-crm/deployment/verify-readiness.cjs https://api.zodo.ca/api/health || true
  fi
  exit "$status"
}
trap restore_on_failure EXIT

cp -p "$STAGE/groups.dto.js" "$MODULE_DIR/.groups.dto.$RELEASE_SHA.tmp"
cp -p "$STAGE/groups.controller.js" "$MODULE_DIR/.groups.controller.$RELEASE_SHA.tmp"
CHANGED=1
mv -f "$MODULE_DIR/.groups.dto.$RELEASE_SHA.tmp" "$MODULE_DIR/groups.dto.js"
mv -f "$MODULE_DIR/.groups.controller.$RELEASE_SHA.tmp" "$MODULE_DIR/groups.controller.js"
pm2 restart zodo-crm-api
node /var/www/zodo-crm/deployment/verify-readiness.cjs https://api.zodo.ca/api/health
echo "Group member API patch $RELEASE_SHA is live; rollback copies remain at $BACKUP"
