#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="${1:-/var/www/zodo-crm}"
NGINX_DIR="${ZODO_NGINX_DIR:-/etc/nginx}"
BACKUPS=()

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run this deployment helper as root." >&2
  exit 1
fi

# Never put backups under sites-enabled: Nginx's wildcard includes them, and
# reload is asynchronous, so deleting one can make the master reject a reload.
BACKUP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/zodo-nginx-backups.XXXXXX")"
trap 'rm -rf "$BACKUP_DIR"' EXIT

install -m 0644 "$REPO_ROOT/deployment/nginx/zodo-security-headers.conf" "$NGINX_DIR/snippets/zodo-security-headers.conf"
install -m 0644 "$REPO_ROOT/deployment/nginx/zodo-spa-routes.conf" "$NGINX_DIR/conf.d/zodo-spa-routes.conf"

SITE_LINKS=()
for candidate in "$NGINX_DIR/sites-enabled"/* "$NGINX_DIR/conf.d"/*; do
  if [[ -f "$candidate" ]] && grep -IqE 'server_name[^;]*(roofing\.zodo\.ca|(^|[[:space:]])(www\.)?zodo\.ca)' "$candidate"; then
    SITE_LINKS+=("$candidate")
  fi
done
if [[ ${#SITE_LINKS[@]} -eq 0 ]]; then
  echo "No ZODO Nginx virtual hosts were found." >&2
  exit 1
fi

declare -A SEEN_SITE_FILES=()
for site_link in "${SITE_LINKS[@]}"; do
  site_file="$(readlink -f "$site_link")"
  if [[ -n "${SEEN_SITE_FILES[$site_file]:-}" ]]; then
    continue
  fi
  SEEN_SITE_FILES[$site_file]=1

  echo "Hardening ZODO virtual host: $site_file"
  backup="$BACKUP_DIR/${#BACKUPS[@]}.conf"
  cp "$site_file" "$backup"
  BACKUPS+=("$site_file:$backup")

  python3 "$REPO_ROOT/deployment/harden_nginx_config.py" "$site_file"
  echo "Verified ZODO directives in $site_file:"
  grep -nE 'server_name|^[[:space:]]*root[[:space:]]|location[[:space:]]+/|include .*zodo-security|zodo-known-route-guard|try_files|add_header (Cache-Control|Pragma|Expires)' "$site_file" || true
done

if ! nginx -t; then
  for pair in "${BACKUPS[@]}"; do
    site_file="${pair%%:*}"
    backup="${pair#*:}"
    cp "$backup" "$site_file"
  done
  nginx -t
  echo "Nginx validation failed; all site files were restored." >&2
  exit 1
fi

systemctl reload nginx
for pair in "${BACKUPS[@]}"; do rm -f "${pair#*:}"; done
echo "ZODO Nginx routing and security headers installed."
