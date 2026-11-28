#!/usr/bin/env bash
set -euo pipefail

# Safe PostgreSQL restore script targeting an isolated restore database
# Usage: TARGET_DATABASE_URL="postgresql://..." ./scripts/restore-db.sh ./backups/projecthub_xxx.dump
BACKUP_FILE="${1:-}"
if [ -z "${BACKUP_FILE}" ] || [ ! -f "${BACKUP_FILE}" ]; then
  echo "ERROR: Valid backup dump file required" >&2
  exit 1
fi
if [ -z "${TARGET_DATABASE_URL:-}" ]; then
  echo "ERROR: TARGET_DATABASE_URL is required (never restore blindly over live DB)" >&2
  exit 1
fi
if [ -f "${BACKUP_FILE}.sha256" ]; then
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

pg_restore --no-owner --no-acl --clean --if-exists --dbname="${TARGET_DATABASE_URL}" "${BACKUP_FILE}"
echo "Restore completed into TARGET_DATABASE_URL"
