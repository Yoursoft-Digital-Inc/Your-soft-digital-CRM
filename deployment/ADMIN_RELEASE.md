# Zodo admin production release

Published successfully on September 8, 2026 at 17:58 UTC (23:28 IST).

- Live URL: https://admin.zodo.ca/
- Release source: `30a0a5c286ef93b30d239c34e10bd8551406b0ad`
- Branch: `codex/admin-four-color-live-20260908`
- Workflow: https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34260197951
- Verified document root: `/var/www/zodo-crm/admin-panel/dist`
- Backup: `/var/backups/zodo-admin/30a0a5c286ef93b30d239c34e10bd8551406b0ad-34260197951-1`

## Scope

Only the production admin static files were published. The backend, database, Nginx configuration, customer CRM, and corporate site were not changed or restarted. Unrelated local `frontend/` edits were excluded. Source is preserved on the release branch; the original dirty working tree and `main` were not reset or merged.

The release was built from the locked dependencies with the production API base `https://api.zodo.ca/api/v1/admin`. No fixture build was uploaded. SSH used the existing repository deployment credentials and strictly verified the operator's already-trusted VPS host key. No new credentials or permissions were created.

## Verification

- Clean production build, lint, fixture smoke checks, and all 14 palette checks passed.
- All 15 publisher tests passed, including partial-write and verification-failure rollback.
- Publisher verified every uploaded file and seven SPA paths through local HTTPS with valid domain/SNI and certificate verification.
- External checks confirmed the deployed entry HTML, both brand SVGs, and all JS/CSS chunks return HTTP 200 and byte-match the production build.
- Live browser shows the new login, loaded SVG logo, and the exact four computed brand colors. Its captured warning/error log was empty at that check.
- Sign-in using the already-filled browser form succeeded; Workspace overview rendered with no visible alert.
- Read-only authenticated checks opened Overview, Accounts, Revenue, Subscriptions, System health, and Support inbox. All expected headings rendered, all visible alert lists were empty, and the captured warning/error log remained empty. No account, billing, or support-record mutation was submitted.

Deployed entry HTML SHA-256: `69f30c02f9fda71f0ec57f929f2e0a8dca5ebdf17b3fb85dc34140a577a260e0`.

Entry assets: `/assets/index-DH8ELZ43.js` and `/assets/index-BOyuY_-N.css`.

Both SVG assets SHA-256: `31225ec68c1350bbd9860987604aaee46297f9b3bb2dd623787119ee7fc79cca` (matches the original supplied SVG exactly).

## Rollback and future releases

The release source is preserved on the branch named above. `deployment/publish_admin.py` discovers and validates the isolated admin virtual host, backs up overwritten files outside the webroot, preserves earlier hashed assets, and atomically replaces the entry HTML last. A failed upload or local HTTPS verification automatically restores the previous files.

For an intentional rollback, upload the trusted publisher from this release to a private temporary directory on the same VPS, then run:

```sh
sudo python3 publish_admin.py rollback --release-id 30a0a5c286ef93b30d239c34e10bd8551406b0ad-34260197951-1
```

The rollback command rejects files modified after this release. Backups remain on the VPS; temporary upload files were removed after publication. The admin-only workflow currently responds to changes on the named release branch; the existing main-branch deployment workflow was deliberately left unchanged.

## Follow-up

Dependencies were not changed in this visual release. The existing lockfile reports 16 package-level audit entries (12 high); `--omit=dev` reports 10 entries (8 high). A bounded review found no clear blocker for static-only publication, but dependency updates remain a separate follow-up. This is not a full security or production-performance audit.
