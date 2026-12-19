# Neon Non-Production Trial: Results

Date: 2026-12-19. Scope: one Neon Free project, Singapore, PostgreSQL 15. No production database changes, no Cloud SQL changes, no production traffic changes.

## Resources created (all free)

| Resource | Identifier | Notes |
|---|---|---|
| Neon organization | `sanju` (plan `free`) | Pre-existing; 0 projects before this trial |
| Neon project | `finance-tracker-migration-trial` (ID kept out of the repo) | Free, `aws-ap-southeast-1`, PostgreSQL 15.20, 6 h history window |
| Neon databases | `finance_tracker_trial` (restored copy), `ft_bench_synthetic` (synthetic fixtures) | Isolated from each other |
| GCP Secret Manager secret | `neon-finance-trial-direct-url` | Direct (non-pooled) connection URL for the trial role. One enabled version |

No other GCP resources were created. No Cloud Run service was deployed. The Auth Proxy and temporary files were removed.

## Results

### 1. Neon compatibility and restore

| Check | Production (Cloud SQL) | Neon trial | Result |
|---|---|---|---|
| PostgreSQL version | 15.20 | 15.20 | Match |
| Base tables | 40 | 40 | Match |
| Indexes | 135 | 135 | Match |
| Constraints | 456 | 456 | Match |
| Triggers | 2 | 2 | Match |
| Functions | 1 | 1 | Match |
| Sequences | 0 | 0 | Match |
| Extensions | plpgsql | plpgsql | Match |
| Flyway successful rows | 28 | 28 | Match |
| Flyway latest by install order | 28 (`default theme light`) | 28 (`default theme light`) | Match |
| Flyway failed rows | 0 | 0 | Match |
| Per-table row counts | see below | identical for all 40 | Match (compared by reading both lists, not a script) |

Restore path: encrypted backup of production (152,880 bytes, created by `scripts/db/backup-finance-db.sh` through the read-only Auth Proxy, PostgreSQL 15 client), then restored into Neon with `scripts/db/restore-finance-db.sh`. Exit 0.

Restore issue found and fixed in the procedure: the restore script writes its temporary plaintext via `mktemp`. When `pg_restore` runs in a container, that path must be visible to the container. Set `TMPDIR` to a shared directory. This is a procedure note, not a script change yet.

Non-zero row counts in the restored copy (identical to production): `statement_import_rows` 143, `categories` 13, `notification_preferences` 18, `flyway_schema_history` 28, `chat_messages` 16, `bills` 4, `merchant_rules` 4, `user_security_events` 7, `chat_conversations` 2, `login_attempts` 2, `persons` 2, `user_preferences` 2, `users` 2, `accounts` 1, `household_preferences` 1, `statement_imports` 1. All other tables are 0, including `transactions`.

### 2. Synthetic fixtures (separate database)

- Database `ft_bench_synthetic` has the production schema (40 tables, schema-only restore, 0 errors) and no production rows.
- Synthetic data: 1 user, 1 account, 1 person, and 10,000 transactions. All are labeled `SYNTH-*`, `source = SYNTHETIC`, `notes = 'SYNTHETIC FIXTURE - NOT REAL DATA'`, and the user email is `@synthetic.invalid`.
- These fixtures are not in the production database or in the restored trial copy.

### 3. Latency (measured from this machine in India to Neon Singapore)

These numbers include the network distance from this machine. They are **not** Cloud Run-to-Neon latency.

| Measurement | Result |
|---|---|
| New connection + first query, warm compute, 10 runs | min 298 ms, median 316 ms, max 408 ms |
| Warm queries, one session | 37–39 ms each |
| Dashboard-style aggregate (10k rows, grouped by month), 5 runs | 56–61 ms each |
| 20 concurrent connections via pooled host, one query each | 456 ms total wall |
| Cold start: first connect after 330 s idle (suspend timeout is 300 s) | 1,100 ms (single sample) |
| Warm connect immediately after cold start | 410 ms |

Cold-start impact: about 0.7 s extra on the first request after a quiet period (single sample, so treat it as an estimate).

**Not tested:** Cloud Run asia-south1 to Neon Singapore. That needs a Cloud Run service or job, which is a new GCP resource, so it is pending approval.

### 4. Neon usage and limits

- Project `subscription_type`: `free_v3`. Plan: Free. Scale-to-zero: always on (cannot be turned off on Free).
- Endpoint suspend timeout reports `0`. Neon's docs say this means "default" (5 minutes). The cold-start test above is consistent with a 5-minute suspend. I did not change it.
- Usage counters: `compute_time_seconds`, `active_time_seconds`, `data_transfer_bytes` and `written_data_bytes` all read `0`. That may be a delay in aggregation. The consumption API is paid-plan only, so it returned no usage data here. **Unverified.**
- Storage: the restored database is about 11 MB, which is about 1% of the 1 GB free limit.
- Free-plan limits from neon.com/pricing: 100 CU-hours per project per month, 5 GB egress per project per month.

### 5. Backup automation and restore

- `scripts/db/backup-finance-db.sh`: produced an encrypted production backup (152,880 bytes). Checksum written.
- `scripts/db/restore-finance-db.sh`: verified the checksum, refused a non-empty target, restored into Neon with exit 0.
- Earlier local test (same scripts): wrong passphrase rejected, tampered file rejected by checksum.
- **Not yet done:** daily scheduling. It needs your passphrase file (`~/.config/finance-backup/key`). Installing a cron job on your machine is an owner step.

## Cost

| Item | Amount | Basis |
|---|---|---|
| Neon Free project | ₹0 | Free plan. Neon says the Free plan is permanent, not a trial, and needs no card |
| Neon compute, storage, egress | ₹0 expected | Within Free limits (see above). Usage counters unverified |
| GCP Secret Manager (one new secret, one version) | ₹0 | Within the free allowance of 6 active versions and 10,000 access operations per billing account (verified against cloud.google.com/secret-manager/pricing) |
| GCP egress for the trial | ₹0 | The restore and benchmark were run from this machine, not from GCP |
| **Total new spend** | **₹0** | No paid plan, add-on or resource was enabled |

## Security notes

- **The trial database password appeared in this session.** Every Neon credential tool returns the password into the conversation, and I used `get_connection_string` to obtain it. I stored it in Secret Manager and kept it out of files and docs. **Recommended: rotate the trial role password** after the trial (`reset_postgres_role_password`, or in the Neon console), then update the Secret Manager version.
- The production password was read from Secret Manager into process environment only. It was never printed.
- Secret Manager secret `neon-finance-trial-direct-url` uses the owner account's default permissions. Restrict it before using it for production.

## Remaining risks

1. Cloud Run to Neon latency is not measured.
2. The cold-start figure is a single sample.
3. Neon usage counters are unverified and the consumption API is unavailable on Free.
4. The 6-hour history window is a recovery gap; encrypted `pg_dump` backups are the only long-term recovery path.
5. The backup schedule is not installed.
6. The `transactions` table is still empty in production. No migration decision should assume it has data.
7. Gmail sync is not configured and was not enabled.

## Decision required before production cutover

Production cutover, Cloud SQL deletion, any paid Neon plan, and any new Cloud Run probe need separate explicit approval.
