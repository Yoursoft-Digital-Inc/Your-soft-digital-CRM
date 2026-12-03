#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${1:?Application directory is required}"
RELEASE_SHA="${2:?Release commit is required}"

if ! [[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]]; then
  echo "Deployment refused: release must be a full commit hash." >&2
  exit 1
fi

cd "$APP_DIR"
git cat-file -e "$RELEASE_SHA^{commit}"
if ! git merge-base --is-ancestor "$RELEASE_SHA" origin/main; then
  echo "Deployment refused: requested release is not on origin/main." >&2
  exit 1
fi
if ! git merge-base --is-ancestor HEAD "$RELEASE_SHA"; then
  echo "Deployment refused: server commits are absent from the requested release." >&2
  exit 1
fi

# Preserve server edits unless their working-tree contents are already present
# in the exact reviewed release. Matching edits can then be staged as part of
# that release; any differing content remains a hard stop for review.
declare -a safe_tracked_paths=()
safe_tracked_count=0
while IFS= read -r -d '' path_name; do
  safe_tracked_paths+=("$path_name")
  safe_tracked_count=$((safe_tracked_count + 1))
done < <(git diff --name-only --no-renames -z HEAD --)

if ((safe_tracked_count > 0)); then
  for path_name in "${safe_tracked_paths[@]}"; do
    if ! git diff --quiet "$RELEASE_SHA" -- "$path_name"; then
      echo "Deployment refused: tracked server changes differ from the reviewed release." >&2
      git status --short >&2
      exit 1
    fi
  done
fi

# An untracked production file can become tracked in a release. Accept it only
# when both its Git blob and file mode already match; staging preserves it in
# the resulting commit tree and avoids overwriting the production copy.
declare -a safe_untracked_paths=()
safe_untracked_count=0
while IFS= read -r -d '' path_name; do
  release_entry="$(git ls-tree -r "$RELEASE_SHA" -- "$path_name")"
  if [[ -z "$release_entry" ]]; then
    continue
  fi

  if [[ -L "$path_name" ]]; then
    local_mode=120000
    local_blob="$(readlink "$path_name" | git hash-object --stdin)"
  elif [[ -f "$path_name" ]]; then
    if [[ -x "$path_name" ]]; then local_mode=100755; else local_mode=100644; fi
    local_blob="$(git hash-object --path="$path_name" "$path_name")"
  else
    echo "Deployment refused: a production path collides with the reviewed release: $path_name" >&2
    exit 1
  fi

  release_mode="${release_entry%% *}"
  release_blob="$(git rev-parse "$RELEASE_SHA:$path_name")"
  if [[ "$local_mode" != "$release_mode" || "$local_blob" != "$release_blob" ]]; then
    echo "Deployment refused: an untracked production file differs from the reviewed release: $path_name" >&2
    exit 1
  fi
  safe_untracked_paths+=("$path_name")
  safe_untracked_count=$((safe_untracked_count + 1))
done < <(git ls-files --others --exclude-standard -z)

if ((safe_tracked_count > 0)); then
  git add -A -- "${safe_tracked_paths[@]}"
fi
if ((safe_untracked_count > 0)); then
  git add -- "${safe_untracked_paths[@]}"
fi

# Also protect untracked and ignored files that collide with the release.
git merge --ff-only --no-overwrite-ignore "$RELEASE_SHA"
echo "Prepared Roofing CRM release $RELEASE_SHA"
