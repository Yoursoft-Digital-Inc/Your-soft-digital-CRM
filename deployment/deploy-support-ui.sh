#!/usr/bin/env bash
set -euo pipefail
release="$1"
[[ "$release" =~ ^[a-f0-9]{40}$ ]] || exit 1
cd /var/www/zodo-crm
checkout=edb7c0261b56fcb7be16ee19bb11a35d63b87778
base=96b5e7369356df306d0ebdab8e4f71f2e4d3d59c
test "$(git rev-parse HEAD)" = "$checkout"
# The previous scoped release is applied without resetting the server checkout.
# Verify its actual file hashes before extending it; never overwrite unknown edits.
python3 - "$checkout" "$base" <<'PY'
import pathlib, subprocess, sys
def tree(ref):
    result = {}
    for entry in subprocess.check_output(['git', 'ls-tree', '-r', '-z', ref, '--', 'frontend', 'corporate-site']).split(b'\0'):
        if entry:
            metadata, path = entry.split(b'\t', 1)
            result[path.decode()] = metadata.split()[2]
    return result
expected_files = tree(sys.argv[1])
previous_release = tree(sys.argv[2])
previous_paths = '''frontend/index.html
frontend/src/pages/Support.tsx
frontend/src/components/ai/GlobalAiFloatingButton.tsx
corporate-site/support-refinements.css
corporate-site/reference/pages/product.html
corporate-site/reference/pages/contact-us.html
corporate-site/reference/pages/pricing.html
frontend/src/pages/StaticLandingPage.tsx
frontend/src/pages/PrivacyPolicyPage.tsx
frontend/src/pages/TermsOfServicePage.tsx
frontend/src/components/public-v2/PublicLegalPage.tsx
frontend/src/components/public-v2/public-legal.css
frontend/src/components/public-v2/MarketingNavbar.tsx
frontend/public/landing/blog-details.css
frontend/public/landing/roofing-blog-details.html
frontend/src/lib/roofing-legal-shell.ts
corporate-site/reference/js/script.js
corporate-site/reference/pages/terms-of-service.html
corporate-site/reference/pages/privacy-policy.html
corporate-site/responsive-overrides.css
corporate-site/build.mjs
corporate-site/site-runtime.js
frontend/src/components/public-v2/StaticPublicEnhancements.tsx
frontend/src/components/public-v2/LandingSections.tsx
frontend/src/lib/roofing-public-content.ts
frontend/public/landing/support-mobile.css
frontend/public/landing/index.html
frontend/public/landing/about-us.html
frontend/public/landing/contact-us.html
frontend/public/landing/product.html'''.splitlines()
for path in previous_paths:
    expected_files[path] = previous_release[path]
for name, expected in expected_files.items():
    path = pathlib.Path(name)
    if not path.is_file():
        raise SystemExit(f'Unexpected production source: {path}')
    actual = subprocess.check_output(['git', 'hash-object', '--', str(path)]).strip()
    if actual != expected:
        raise SystemExit(
            f'Production source differs from the verified baseline: {path} '
            f'(actual {actual.decode()}, expected {expected.decode()})'
        )
print('Verified previous public UI release source hashes')
PY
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
  frontend/src/App.tsx frontend/src/pages/DemoBookingRedirect.tsx \
  frontend/src/pages/StaticLandingPage.tsx \
  frontend/src/pages/Support.tsx \
  frontend/src/components/ai/GlobalAiFloatingButton.tsx \
  frontend/src/components/public-v2/StaticPublicEnhancements.tsx \
  frontend/src/components/public-v2/PublicLegalPage.tsx frontend/src/components/public-v2/public-legal.css \
  frontend/src/components/public-v2/MarketingNavbar.tsx \
  frontend/src/components/public-v2/LandingSections.tsx frontend/src/lib/roofing-public-content.ts \
  frontend/public/landing/blog-details.css frontend/public/landing/roofing-blog-details.html \
  frontend/public/landing/index.html \
  frontend/public/landing/support-mobile.css frontend/public/landing/about-us.html \
  frontend/public/landing/contact-us.html frontend/public/landing/product.html \
  corporate-site/build.mjs corporate-site/site-runtime.js corporate-site/responsive-overrides.css \
  corporate-site/support-refinements.css corporate-site/reference/js/script.js \
  corporate-site/reference/pages/product.html corporate-site/reference/pages/contact-us.html \
  corporate-site/reference/pages/pricing.html \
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
