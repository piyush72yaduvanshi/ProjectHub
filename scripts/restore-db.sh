#!/usr/bin/env bash
set -euo pipefail
umask 077
# Restore only to a newly provisioned, empty recovery instance/database. No --clean / drop.
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL required}"
: "${DATABASE_URL:?Source DATABASE_URL required for identity check}"
[[ "${PROJECTHUB_RESTORE_ACK:-}" == ISOLATED_EMPTY_TARGET ]] || { echo 'Explicit isolated target acknowledgement required' >&2; exit 1; }
backup="${1:-}"
[[ -f "$backup" && -f "$backup.sha256" ]] || { echo 'Backup and checksum required' >&2; exit 1; }
# Require a disposable named database; check actual connected database below too.
export PGDATABASE="$(node -e '
const target=new URL(process.env.TARGET_DATABASE_URL),source=new URL(process.env.DATABASE_URL);
if(!["postgres:","postgresql:"].includes(target.protocol)||!/^\/projecthub_restore_[a-z0-9_]+$/.test(target.pathname)||target.pathname===source.pathname)throw Error("Target must be a separately named projecthub_restore_* database");
if(target.searchParams.get("schema")==="public")target.searchParams.delete("schema");
process.stdout.write(target.href);
')"
# Do not permit a supplied manifest to reference other files.
expected="$(awk 'NR==1 {print $1}' "$backup.sha256")"
[[ "$expected" =~ ^[0-9a-fA-F]{64}$ ]] || { echo 'Invalid checksum' >&2; exit 1; }
actual="$(sha256sum "$backup" | cut -d ' ' -f1)"
[[ "${expected,,}" == "$actual" ]] || { echo 'Backup checksum mismatch' >&2; exit 1; }
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
input="$backup"
if [[ "$backup" == *.enc ]]; then
  : "${BACKUP_ENCRYPTION_KEY:?Encrypted backup requires key}"
  input="$stage/decrypted.dump"
  openssl enc -d -aes-256-cbc -pbkdf2 -in "$backup" -out "$input" -pass env:BACKUP_ENCRYPTION_KEY
fi
pg_restore --list "$input" >/dev/null
database="$(psql --dbname="$PGDATABASE" -X -v ON_ERROR_STOP=1 -Atc 'SELECT current_database()')"
[[ "$database" =~ ^projecthub_restore_[a-z0-9_]+$ ]] || { echo 'Connected database is not an isolated recovery target' >&2; exit 1; }
server_major="$(psql --dbname="$PGDATABASE" -X -v ON_ERROR_STOP=1 -Atc "SELECT current_setting('server_version_num')::int / 10000")"
client_major="$(pg_restore --version | sed -E 's/^[^0-9]*([0-9]+).*/\1/')"
[[ "$server_major" == "$client_major" ]] || { echo "PostgreSQL pg_restore major must match server major ($server_major)" >&2; exit 1; }
objects="$(psql --dbname="$PGDATABASE" -X -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_%' AND c.relkind IN ('r','p','v','m','S','f')")"
[[ "$objects" == 0 ]] || { echo 'Recovery target is not empty; refusing restore' >&2; exit 1; }
pg_restore --no-owner --no-acl --single-transaction --exit-on-error --dbname="$PGDATABASE" "$input"
printf 'Restore completed in isolated database %s\n' "$database"
