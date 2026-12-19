#!/usr/bin/env bash
# Restore an encrypted backup made by backup-finance-db.sh into a TARGET database.
#
# Safety rules:
#   - Never restores into the production instance by default. TARGET must be set explicitly.
#   - Refuses to restore into a database that already has tables, unless ALLOW_NONEMPTY=1.
#   - Verifies the encrypted file's SHA-256 before decrypting.
#
# Usage:
#   KEY_FILE=~/.config/finance-backup/key PG_RESTORE=pg_restore \
#     PGHOST=... PGPORT=... PGUSER=... PGPASSWORD=... TARGET=finance_restore_test \
#     scripts/db/restore-finance-db.sh path/to/finance_tracker-<stamp>.dump.enc
set -euo pipefail

enc="${1:?usage: $0 <backup.dump.enc>}"
: "${KEY_FILE:?KEY_FILE required}"
: "${TARGET:?TARGET database name required (never assume production)}"
: "${PGHOST:?PGHOST required}"
: "${PGUSER:?PGUSER required}"
PGPORT="${PGPORT:-5432}"
PG_RESTORE="${PG_RESTORE:-pg_restore}"
PSQL="${PSQL:-psql}"
export PGHOST PGPORT PGUSER

perm=$(stat -c '%a' "$KEY_FILE")
if [ "$perm" != "600" ] && [ "$perm" != "400" ]; then
  echo "ERROR: $KEY_FILE must be mode 600 or 400 (found $perm)" >&2
  exit 1
fi

# 1. Integrity: compare against the recorded checksum.
if [ -f "$enc.sha256" ]; then
  ( cd "$(dirname "$enc")" && sha256sum -c "$(basename "$enc").sha256" )
else
  echo "ERROR: missing checksum file $enc.sha256" >&2
  exit 1
fi

# 2. Refuse a non-empty target unless explicitly allowed.
tables=$("$PSQL" -X -At -d "$TARGET" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")
if [ "$tables" != "0" ] && [ "${ALLOW_NONEMPTY:-0}" != "1" ]; then
  echo "ERROR: $TARGET already has $tables public tables. Set ALLOW_NONEMPTY=1 only for a disposable target." >&2
  exit 1
fi

# 3. Decrypt to a private temp file, restore, then remove the plaintext.
plain=$(mktemp)
chmod 600 "$plain"
trap 'rm -f "$plain"' EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass "file:$KEY_FILE" -in "$enc" -out "$plain"

# --no-owner/--no-acl so the restore works on any server (e.g. Neon) regardless of role names.
"$PG_RESTORE" --no-owner --no-acl -d "$TARGET" "$plain"
echo "OK: restored into $TARGET"
