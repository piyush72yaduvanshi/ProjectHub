#!/usr/bin/env bash
set -euo pipefail
umask 077
# PostgreSQL custom dump. Store outside the application container and use encrypted, immutable remote storage.
: "${DATABASE_URL:?DATABASE_URL required}"
BACKUP_DIR="${1:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || { echo "Invalid retention days" >&2; exit 1; }
mkdir -p "$BACKUP_DIR"
stage="$(mktemp -d "$BACKUP_DIR/.projecthub-backup.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
name="projecthub_$(date -u +%Y%m%dT%H%M%SZ)_${stage##*.}.dump"
# Prisma's schema query option is not a libpq option. Reject unrelated unsupported URLs at libpq.
export PGDATABASE="$(node -e 'const u=new URL(process.env.DATABASE_URL);if(u.searchParams.get("schema")==="public")u.searchParams.delete("schema");process.stdout.write(u.href)')"
server_major="$(psql --dbname="$PGDATABASE" -X -v ON_ERROR_STOP=1 -Atc "SELECT current_setting('server_version_num')::int / 10000")"
client_major="$(pg_dump --version | sed -E 's/^[^0-9]*([0-9]+).*/\1/')"
[[ "$server_major" == "$client_major" ]] || { echo "PostgreSQL pg_dump major must match server major ($server_major)" >&2; exit 1; }
pg_dump --dbname="$PGDATABASE" --format=custom --no-owner --no-acl --file="$stage/$name"
pg_restore --list "$stage/$name" >/dev/null
if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$stage/$name" -out "$stage/$name.enc" -pass env:BACKUP_ENCRYPTION_KEY
  rm -- "$stage/$name"
  name="$name.enc"
fi
(cd "$stage"; sha256sum "$name" > "$name.sha256")
mv -- "$stage/$name" "$BACKUP_DIR/$name"
mv -- "$stage/$name.sha256" "$BACKUP_DIR/$name.sha256"
if (( RETENTION_DAYS > 0 )); then
  find "$BACKUP_DIR" -maxdepth 1 -type f -name 'projecthub_*.dump*' -mtime "+$RETENTION_DAYS" -delete
fi
printf 'Backup written: %s\n' "$BACKUP_DIR/$name"
