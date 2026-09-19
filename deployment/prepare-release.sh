#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${1:?Application directory is required}"
RELEASE_SHA="${2:?Release commit is required}"

if ! [[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]]; then
  echo "Deployment refused: release must be a full commit hash." >&2
  exit 1
fi

cd "$APP_DIR"
if ! git diff --quiet --ignore-submodules=none || ! git diff --cached --quiet --ignore-submodules=none; then
  echo "Deployment refused: tracked server changes need review." >&2
  git status --short >&2
  exit 1
fi

git cat-file -e "$RELEASE_SHA^{commit}"
if ! git merge-base --is-ancestor "$RELEASE_SHA" origin/main; then
  echo "Deployment refused: requested release is not on origin/main." >&2
  exit 1
fi
if ! git merge-base --is-ancestor HEAD "$RELEASE_SHA"; then
  echo "Deployment refused: server commits are absent from the requested release." >&2
  exit 1
fi

# Also protect untracked and ignored files that collide with the release.
git merge --ff-only --no-overwrite-ignore "$RELEASE_SHA"
echo "Prepared Roofing CRM release $RELEASE_SHA"
