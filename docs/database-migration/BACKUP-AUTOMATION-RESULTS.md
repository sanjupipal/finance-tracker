# Backup Automation Results

Date: 2026-12-19 (UTC). Scripts: `scripts/db/backup-finance-db.sh` and `scripts/db/restore-finance-db.sh`.

## Status: tested, NOT scheduled

Scheduling was not installed. The owner's gating conditions are not all met:

| Condition | Status |
|---|---|
| Owner-provided passphrase file exists | **No.** `~/.config/finance-backup/key` does not exist. Owner must create it |
| Backup destination selected | **No.** Default is `~/finance-backups`. Owner must confirm |
| Adequate disk space | **Partly.** `/` has 12 GB free (92% used). A backup is about 150 KB, so space is ample for 14 days, but the disk is nearly full overall |
| Backup and restore tests pass | **Yes** (below) |

## Tests run (2026-12-19)

| Test | Result |
|---|---|
| Encrypted backup from production, read-only, via Cloud SQL Auth Proxy | PASS: 152,880 bytes |
| SHA-256 of the encrypted file | PASS (`sha256sum -c` OK) |
| Restore into an isolated PostgreSQL 15 container (no network path to production) | PASS, exit 0 |
| Restored copy: tables, Flyway successful rows | PASS: 40 tables, 28 rows |
| Earlier tests (same scripts): wrong passphrase rejected, tampered file rejected | PASS |
| Plaintext leak check (no `PGDMP` marker in encrypted output) | PASS |

The temporary key, dumps and the test container were deleted after each run. The key used for these tests is gone, so **no backup from these tests can be decrypted**. That is intended: these were test artifacts.

## Properties checked against the requirements

| Requirement | Status |
|---|---|
| Daily encrypted PostgreSQL backup | Script ready. Not scheduled |
| AES-256 encryption | Yes: `openssl enc -aes-256-cbc -pbkdf2 -iter 600000` |
| SHA-256 integrity | Yes: checksum of the encrypted file, verified before decryption |
| 14-day retention | Yes: `RETAIN_DAYS=14` prunes encrypted backups and their checksums |
| No plaintext retention | Yes: the plaintext dump goes to a `mktemp` file, removed on exit. Restore uses a private temp file, also removed on exit. The backup script writes the dump to a temp file and removes it on exit |
| Passphrase file permission 600 | Yes: the script refuses any mode other than 600 or 400 |
| No secrets in logs | Yes: the scripts never echo the passphrase or the DB password. `PGPASSWORD` is set by the caller |

**Known gap:** the backup script writes the dump to a temp file in `$BACKUP_DIR`, which is then encrypted. That plaintext file is briefly on disk. It is removed on exit, including on error, but it is still plaintext on disk for the duration of the run. Piping `pg_dump` straight into `openssl` would avoid this. Recommended before scheduling.

## Scheduling (not installed)

Proposed when the owner is ready: a user-level systemd timer or cron job on this machine, running daily, with the passphrase file at `~/.config/finance-backup/key` (mode 600) and `KEY_FILE` pointing to it.

**Limitation:** a local schedule runs only while this machine is on. A missed day is not backfilled. Monthly restore tests are still required.

## Remaining actions

1. Owner: create the passphrase file and back it up in a password manager.
2. Owner: choose the backup destination and confirm it is not the Trash.
3. Engineering: switch the backup to a pipe so plaintext never touches disk (recommended).
4. Owner: approve the schedule install.
