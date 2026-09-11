#!/usr/bin/env bash
set -euo pipefail
release="$1"
[[ "$release" =~ ^[a-f0-9]{40}$ ]] || exit 1
cd /var/www/zodo-crm
base=edb7c0261b56fcb7be16ee19bb11a35d63b87778
test "$(git rev-parse HEAD)" = "$base"
git diff --quiet -- frontend corporate-site
git diff --cached --quiet -- frontend corporate-site
for entry in 'roofing.zodo.ca:/var/www/zodo-crm/frontend/dist' 'zodo.ca:/var/www/zodo-landing/frontend/build'; do
  host="${entry%%:*}"
  target="${entry#*:}"
  configured=$(awk '$1 == "root" {gsub(";", "", $2); print $2}' "/etc/nginx/sites-enabled/$host" | sort -u)
  test "$configured" = "$target"
  test -d "$target"
  test ! -L "$target"
done
backup="/var/backups/zodo-support-ui/$release"
test ! -e "$backup"
install -d -m 700 "$backup"
stage=$(mktemp -d /var/tmp/zodo-support-ui.XXXXXX)
chmod 755 "$stage"
git diff --binary "$base" "$release" -- \
  frontend/index.html frontend/src/pages/StaticLandingPage.tsx \
  frontend/src/pages/PrivacyPolicyPage.tsx frontend/src/pages/TermsOfServicePage.tsx \
  frontend/src/components/public-v2/PublicLegalPage.tsx \
  frontend/src/components/public-v2/public-legal.css frontend/src/lib/roofing-legal-shell.ts \
  corporate-site/reference/js/script.js corporate-site/reference/pages/terms-of-service.html \
  corporate-site/reference/pages/privacy-policy.html corporate-site/responsive-overrides.css \
  > "$backup/source.patch"
git apply --check "$backup/source.patch"
applied=false
rollback_source() {
  code=$?
  if [ "$code" -ne 0 ] && [ "$applied" = true ]; then
    git apply -R "$backup/source.patch"
  fi
  exit "$code"
}
trap rollback_source EXIT
git apply "$backup/source.patch"
applied=true
cd frontend
# Keep the existing production environment and dependencies unchanged.
./node_modules/.bin/vite build --outDir "$stage/roofing" --emptyOutDir
cd ..
node corporate-site/build.mjs
git show "$release:deployment/publish_support_static.py" > "$stage/publish.py"
python3 "$stage/publish.py" "$stage/roofing" corporate-site/dist "$backup"
printf '%s\n' "$release" > "$backup/release-sha"
trap - EXIT
echo "Support UI release complete. Backups: $backup"
