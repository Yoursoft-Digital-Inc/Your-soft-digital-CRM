# Database backups

Every deploy runs `node deployment/backup-database.cjs <release-sha>` before
migrations (see `.github/workflows/deploy.yml`). It:

1. writes a `pg_dump --format=custom` archive, verifies it with
   `pg_restore --list`, and stores it with a `.json` manifest (release,
   size, sha256) in a private directory (mode 0700, files 0600);
2. prunes older backups (retention);
3. optionally copies the new backup off the server with rclone.

A failed dump or verification stops the deploy before any migration runs.
Pruning and the off-server copy only run after a verified backup.

## Settings (backend `.env` or the deploy user's environment)

| Variable | Default | Meaning |
| --- | --- | --- |
| `ZODO_BACKUP_DIR` | `~/.local/state/zodo-crm/backups` | Where backups are kept on the VPS. |
| `ZODO_BACKUP_RETENTION_DAYS` | `14` | Backups older than this many days are deleted after each new backup. The newest backup is always kept. Must be a whole number, 1 or more. |
| `ZODO_BACKUP_REMOTE` | unset | rclone destination, e.g. `offsite:zodo-backups`. Unset means no off-server copy. |

Only files named like the tool's own backups
(`2026-12-20T10-00-00-000Z-<12 hex>.dump` and their `.json`) are pruned;
anything else in the directory is left alone.

## Off-server copy (optional)

1. Install rclone on the VPS and create a remote as the deploy user
   (`rclone config`), e.g. an S3 or Backblaze B2 bucket named `offsite`.
   Give its credentials write access to that bucket only.
2. Set `ZODO_BACKUP_REMOTE=offsite:zodo-backups` in `backend/.env`.
3. The next deploy uploads the dump and its manifest with
   `rclone copyto`. If the upload fails the deploy logs a warning and keeps
   the verified local backup; it does not block the release.
4. Retention on the remote is not managed by this script: set a lifecycle
   rule on the bucket (for example, expire objects after 30 days).

## Restore

```sh
pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL" <backup>.dump
```

Check the archive first with `pg_restore --list <backup>.dump` and compare
`sha256sum <backup>.dump` with the manifest.
