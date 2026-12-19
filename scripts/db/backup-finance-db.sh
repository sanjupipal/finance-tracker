#!/usr/bin/env bash
# Encrypted pg_dump backup of the finance_tracker database.
#
# Requirements (all free, all local):
#   - PostgreSQL client matching the server major version (default: $PG_DUMP, else pg_dump)
#   - openssl (AES-256-CBC, PBKDF2)
#
# Secrets: the database password is read from PGPASSWORD (set by the caller; never printed).
# The encryption passphrase is read from KEY_FILE, which must be mode 600 and live OUTSIDE the repo.
#
# Usage:
#   KEY_FILE=~/.config/finance-backup/key PGHOST=127.0.0.1 PGPORT=5433 PGUSER=finance_app \
#     PGPASSWORD=... scripts/db/backup-finance-db.sh
#
# Output: $BACKUP_DIR/finance_tracker-<UTC timestamp>.dump.enc plus a .sha256 file.
set -euo pipefail

: "${KEY_FILE:?KEY_FILE must point to the encryption passphrase file (outside the repo)}"
: "${PGHOST:?PGHOST required}"
: "${PGUSER:?PGUSER required}"
PGPORT="${PGPORT:-5432}"
PGDATABASE="${PGDATABASE:-finance_tracker}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/finance-backups}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"
PG_DUMP="${PG_DUMP:-pg_dump}"
export PGHOST PGPORT PGUSER PGDATABASE

# Refuse to run with a world- or group-readable passphrase file.
perm=$(stat -c '%a' "$KEY_FILE")
if [ "$perm" != "600" ] && [ "$perm" != "400" ]; then
  echo "ERROR: $KEY_FILE must be mode 600 or 400 (found $perm)" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

stamp=$(date -u +%Y%m%dT%H%M%SZ)
out="$BACKUP_DIR/finance_tracker-$stamp.dump.enc"
tmp=$(mktemp "$BACKUP_DIR/.dump.XXXXXX")
trap 'rm -f "$tmp"' EXIT

# Consistent snapshot: one transaction, read-only, custom format, no owner/ACL info.
"$PG_DUMP" -Fc --no-owner --no-acl --serializable-deferrable -f "$tmp"

# Encrypt. The passphrase is passed by file, never on the command line.
openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass "file:$KEY_FILE" -in "$tmp" -out "$out"
chmod 600 "$out"

# Checksum of the ENCRYPTED file, so corruption is detected before decrypting.
( cd "$BACKUP_DIR" && sha256sum "$(basename "$out")" > "$(basename "$out").sha256" )

# Retention: delete encrypted backups older than RETAIN_DAYS (daily tier only).
find "$BACKUP_DIR" -maxdepth 1 -name 'finance_tracker-*.dump.enc' -mtime +"$RETAIN_DAYS" -print -delete \
  | while read -r f; do rm -f "$f.sha256"; done

echo "OK: $out ($(stat -c %s "$out") bytes)"
