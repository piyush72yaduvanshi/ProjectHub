#!/usr/bin/env bash
set -euo pipefail

# Non-destructive PostgreSQL backup script
# Usage: ./scripts/backup-db.sh [output_dir]
BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "${BACKUP_DIR}"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

OUT_FILE="${BACKUP_DIR}/projecthub_${TIMESTAMP}.dump"
pg_dump --format=custom --no-owner --no-acl --file="${OUT_FILE}" "${DATABASE_URL}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"
echo "Backup written to ${OUT_FILE}"
