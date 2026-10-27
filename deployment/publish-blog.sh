#!/usr/bin/env bash
set -euo pipefail
STAGE="${1:?private staging directory required}"
RELEASE_ID="${2:?release identity required}"
ARCHIVE_SHA256="${3:?archive digest required}"
[[ "$STAGE" =~ ^/tmp/zodo-blog-release\.[a-zA-Z0-9]+$ ]]
[[ "$RELEASE_ID" =~ ^[a-f0-9]{40}-[0-9]+-[0-9]+$ ]]
[[ "$ARCHIVE_SHA256" =~ ^[a-f0-9]{64}$ ]]
test -d "$STAGE" && test ! -L "$STAGE"
printf '%s  %s\n' "$ARCHIVE_SHA256" "$STAGE/source.tgz" | sha256sum --check --status
mkdir -m 700 "$STAGE/source"
tar --no-same-owner -xzf "$STAGE/source.tgz" -C "$STAGE/source"
NODE_RUNTIME="$(command -v node)"
ARGS=(publish --source "$STAGE/source" --release-id "$RELEASE_ID" --node-runtime "$NODE_RUNTIME")
if [[ "$(id -u)" == 0 ]]; then
  python3 "$STAGE/source/deployment/publish-blog.py" "${ARGS[@]}"
else
  sudo -S -p '' python3 "$STAGE/source/deployment/publish-blog.py" "${ARGS[@]}"
fi
