#!/usr/bin/env bash
set -euo pipefail

# Safe PostgreSQL restore script targeting an isolated restore database
# Usage: TARGET_DATABASE_URL="postgresql://..." ./scripts/restore-db.sh ./backups/projecthub_xxx.dump[.enc]
BACKUP_FILE="${1:-}"

log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
}

if [ -z "${BACKUP_FILE}" ] || [ ! -f "${BACKUP_FILE}" ]; then
  echo "ERROR: Valid backup file required" >&2
  exit 1
fi

if [ -z "${TARGET_DATABASE_URL:-}" ]; then
  echo "ERROR: TARGET_DATABASE_URL is required (never restore blindly over live DB)" >&2
  exit 1
fi

if [ -n "${DATABASE_URL:-}" ] && [ "${TARGET_DATABASE_URL}" = "${DATABASE_URL}" ]; then
  echo "ERROR: TARGET_DATABASE_URL must NOT equal DATABASE_URL (refusing to overwrite source/live DB)" >&2
  exit 1
fi

if [ -f "${BACKUP_FILE}.sha256" ]; then
  log "Verifying SHA-256 checksum..."
  (
    cd "$(dirname "${BACKUP_FILE}")"
    sha256sum -c "$(basename "${BACKUP_FILE}").sha256"
  )
fi

RESTORE_INPUT="${BACKUP_FILE}"
TEMP_DECRYPTED=""
cleanup() {
  if [ -n "${TEMP_DECRYPTED}" ] && [ -f "${TEMP_DECRYPTED}" ]; then
    rm -f "${TEMP_DECRYPTED}"
  fi
}
trap cleanup EXIT

if [[ "${BACKUP_FILE}" == *.enc ]]; then
  if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
    echo "ERROR: BACKUP_ENCRYPTION_KEY is required to restore encrypted backup" >&2
    exit 1
  fi
  TEMP_DECRYPTED="$(mktemp)"
  openssl enc -d -aes-256-cbc -pbkdf2 -in "${BACKUP_FILE}" -out "${TEMP_DECRYPTED}" -pass env:BACKUP_ENCRYPTION_KEY
  RESTORE_INPUT="${TEMP_DECRYPTED}"
  log "Decrypted backup into temporary file"
fi

log "Restoring into TARGET_DATABASE_URL..."
pg_restore --no-owner --no-acl --clean --if-exists --dbname="${TARGET_DATABASE_URL}" "${RESTORE_INPUT}"
log "Restore completed into TARGET_DATABASE_URL"
