#!/usr/bin/env bash
set -euo pipefail

# Non-destructive PostgreSQL backup script with optional AES-256 encryption & retention
# Usage: DATABASE_URL="postgresql://..." ./scripts/backup-db.sh [output_dir]
BACKUP_DIR="${1:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "${BACKUP_DIR}"

log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
}

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

RAW_FILE="${BACKUP_DIR}/projecthub_${TIMESTAMP}.dump"
FINAL_FILE="${RAW_FILE}"

log "Starting PostgreSQL backup..."
pg_dump --format=custom --no-owner --no-acl --file="${RAW_FILE}" "${DATABASE_URL}"

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  ENC_FILE="${RAW_FILE}.enc"
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "${RAW_FILE}" -out "${ENC_FILE}" -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "${RAW_FILE}"
  FINAL_FILE="${ENC_FILE}"
  log "Backup encrypted with AES-256-CBC (PBKDF2)"
fi

(
  cd "${BACKUP_DIR}"
  sha256sum "$(basename "${FINAL_FILE}")" > "$(basename "${FINAL_FILE}").sha256"
)

if [ "${RETENTION_DAYS}" -gt 0 ] 2>/dev/null; then
  find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name "projecthub_*.dump*" \) -mtime +"${RETENTION_DAYS}" -delete || true
fi

log "Backup written and checksummed: ${FINAL_FILE}"
