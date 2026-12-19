# Backup and Recovery Plan

Status: design, plus a restore test completed 2026-12-19 in an isolated local container. No production data was changed.

## Current state (verified)

- Cloud SQL automated daily backups: working, all successful in the last 5 days.
- Point-in-time recovery: enabled, ~7 days.
- Backup size and retention beyond what the API returned: not verified.

## Restore test (completed)

Procedure run on 2026-12-19:

1. Read-only `pg_dump -Fc --no-owner --no-acl` of `finance_tracker` through the Auth Proxy, using a read-only role. Dump: 154,288 bytes.
2. Restored into a throwaway `postgres:15-alpine` container on localhost, with no network path to production.
3. Restore ran with the host's PostgreSQL 18 `pg_restore`. The container's PostgreSQL 15 `pg_restore` cannot read the PG18 dump format.
4. Compared row counts for all 40 tables against production.

Results:

| Check | Result |
|---|---|
| Exit code / errors | Exit 1 with one ignored error: `transaction_timeout` (PG17+ setting). Not a data error |
| Table row counts | **All 40 match production exactly** |
| Flyway history | 28 successful rows, matches |
| Indexes | 135, matches |
| Triggers | 2, matches |

The test dump and the comparison files were deleted after the test. The container was stopped.

**Not yet done:** a restore into a Neon project (requires Neon account, owner approval). The local restore proves the dump format is sound. It does not prove Neon accepts it.

## Implemented scripts (2026-12-19)

- `scripts/db/backup-finance-db.sh`: read-only `pg_dump -Fc --serializable-deferrable`, encrypted with `openssl enc -aes-256-cbc -pbkdf2 -iter 600000`, SHA-256 of the encrypted file, retention pruning (default 14 days). Refuses a passphrase file that is not mode 600/400.
- `scripts/db/restore-finance-db.sh`: verifies the checksum first, refuses a non-empty target unless `ALLOW_NONEMPTY=1`, requires `TARGET` to be set explicitly, decrypts to a private temp file, and restores with `--no-owner --no-acl`.

**Why `openssl` and not `age`:** `age` is not installed here, and `openssl` already is. Both are free. `age` would be a reasonable later upgrade; it is not required.

### Test results (2026-12-19, isolated)

| Test | Result |
|---|---|
| Encrypted backup from production (read-only, through Auth Proxy, PG15 client) | PASS: 152,880 bytes |
| Plaintext leak check (no `PGDMP` marker in the output) | PASS |
| Checksum verification and restore into a local PG15 container | PASS, exit 0 |
| Row counts, all 40 tables, production vs restored | PASS, all match |
| Flyway success rows in restored copy | PASS, 28 |
| Wrong passphrase | PASS: rejected, exit 1 |
| Tampered backup file | PASS: rejected by checksum, exit 1 |

**Not yet done:**
- The daily schedule is not installed. Setting up cron or a systemd timer on your machine is an owner step, and the passphrase file must be created by you.
- The restore has been tested only into a local PostgreSQL 15 container. **Not yet tested into Neon.**
- The test passphrase and dumps were deleted after the run. The temporary copy was never stored in the repo.

**Owner setup (one time):**
```bash
mkdir -p ~/.config/finance-backup && chmod 700 ~/.config/finance-backup
head -c 32 /dev/urandom | base64 > ~/.config/finance-backup/key && chmod 600 ~/.config/finance-backup/key
```
Store a copy of that key in your password manager. A lost key makes every backup unrecoverable.

## Backup design (proposed)

### What is backed up

- **Daily:** `pg_dump -Fc` of `finance_tracker`, custom format, compressed. Use the PostgreSQL **15** client, to match production and avoid the `transaction_timeout` issue.
- **Before each migration or schema change:** a manual dump, labeled with the Flyway version.
- **Globals:** `pg_dumpall --globals-only` once per month. This captures roles only, no data.

### Encryption

- Encrypt every dump with **`age`** (open source, free) before it leaves the machine that created it.
- Keys: generate an `age` identity on the owner's machine. Store the private key in a password manager. Never store it in the repo, in Secret Manager's plain values, or in CI.
- Encryption is not optional. A plain dump of this database contains personal financial data.

### Where backups go

| Location | Cost | Decision |
|---|---|---|
| Owner's local disk, encrypted | ₹0 | **Recommended primary** |
| Cloud SQL automated backups | Already paid, existing | Keep until Cloud SQL is decommissioned |
| New GCS bucket | Paid (asia-south1 is not in the free Standard tier) | **Needs approval**; not proposed now |
| Second location (e.g. external drive, Git-ignored share) | ₹0 | Owner to choose |

No new paid storage is recommended. The 11 MB database makes a local encrypted copy cheap and practical.

### Retention

| Tier | Keep |
|---|---|
| Daily | 14 days |
| Weekly (Sundays) | 8 weeks |
| Monthly (1st) | 12 months |
| Pre-migration | Keep indefinitely until the owner deletes them |

Total storage at 11 MB per dump: under 1 GB for all tiers.

### Schedule

Run daily by a local cron job or systemd timer on the owner's machine. The machine must be on at the scheduled time, so a missed run is possible. Record each run's outcome in a log. Add a restore-test step once a month (see below).

## Restoration procedure

1. Verify the checksum of the dump file against the recorded SHA-256.
2. Decrypt with `age` using the private key.
3. Create a target database. Use a PostgreSQL 15 server (Neon or a local container).
4. Run `pg_restore --no-owner --no-acl -d <target>`.
5. Ignore only known benign errors, after reading them. Record each one.
6. Verify:
   - Flyway history: 28 successful rows.
   - Row counts for all 40 tables against the recorded baseline.
   - Index count: 135. Trigger count: 2.
7. Only then point the application at the restored database.

## Monthly restore test

Run the restoration procedure against a local throwaway container once a month. Record the result. A backup that has never been restored is not a backup.

## Neon recovery limits

| Item | Neon Free | Cloud SQL |
|---|---|---|
| Point-in-time recovery | **6 hours** | ~7 days |
| Manual snapshots | 1 | — |
| Automated daily backups | Not included on Free | Yes |

**Consequence:** after migration, the only reliable recovery path is the encrypted `pg_dump` backups above. If the owner needs longer PITR than a day, Neon Free is not sufficient, and a paid plan would need approval.

## Rollback

- Keep Cloud SQL running and intact until a separate owner approval.
- If Neon fails in production: stop writes, take a final dump of Neon, restore the previous Cloud SQL configuration, and reconcile any writes made to Neon. See the migration plan's Phase 9.
