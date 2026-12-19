# Production Readiness Report: Neon Free Migration

Date: 2026-12-19 (UTC). Status: **NO-GO for production cutover.** Production remains on Cloud SQL, unchanged.

> **Update (later on 2026-12-19):** the backend has now run against the Neon trial. Its connections are released and the compute suspends; see `PHASE3-4-COMPATIBILITY-RESULTS.md`. This closes blocker 1 for a locally run backend (not yet from Cloud Run). Status stays **NO-GO**: blockers 2-6 are unchanged.

> **Superseded (later on 2026-12-19):** the owner chose to switch production to Neon without migrating data. The backend now runs on Neon; Cloud SQL is stopped.

## Summary

| Criterion (from the owner's GO list) | Status | Evidence |
|---|---|---|
| Neon suspension behavior verified | **Partly.** Suspension at 5 min verified once | `NEON-SUSPENSION-DIAGNOSTIC.md` |
| Projected compute < 80 CU-h/month | **Not verified.** Estimated under 80 only if the backend releases idle connections | `NEON-COMPUTE-USAGE-REPORT.md` |
| Storage within Free limit | **Yes.** 11 MB of 1 GB | Restore validation |
| Network transfer within Free limit | **Yes, by estimate.** 0.94 MB transferred in the trial (`data_transfer_bytes`). Free limit 5 GB/month | Neon branch counters |
| Backup automation works | **Partly.** Tested, not scheduled | `BACKUP-AUTOMATION-RESULTS.md` |
| Backup restoration succeeds | **Yes.** Isolated PostgreSQL 15 restore, 40 tables, 28 Flyway rows | Backup test, 2026-12-19 |
| Credentials secured | **No.** Trial credentials were exposed in conversation transcripts (see below) | Section 4 |
| Post-test data integrity verified | **Yes, key tables.** Full per-table recheck not re-run | `DATA-INTEGRITY-RECHECK.md` |
| Backend connection behavior acceptable | **Not tested against the backend.** Only the probe was measured | `CLOUD-RUN-NEON-BENCHMARK.md` |
| No unexpected infrastructure charges | **Yes, as far as measured.** Probe deleted; no new paid resources | Cleanup records |

Under the owner's rule, GO needs every criterion met. Five are not met or are partly met, so the recommendation is **NO-GO**.

## 1. Neon suspension

Verified: the compute suspended 5 min 1 s after its last activity, in a controlled test with no clients. Compute time did not change while idle.

Not resolved: the earlier "still active after 10 minutes" reading did not reproduce. It may have been caused by a probe request shortly before the check, or by lag in the state field. Neon's API reports `suspend_timeout_seconds: 0`, and the setting can't be changed on this account (HTTP 412). The behavior matches the documented Free plan.

## 2. Compute usage

Measured usage in the whole trial: **0.065 CU-hours** (936 s active at 0.25 CU). That is well within the 100 CU-hour Free allowance.

The projection depends on the backend, which has not been run against Neon. A running backend with Hikari `minimum-idle: 2` keeps two connections open, which can stop compute from suspending. If it never suspends, usage is **182.5 CU-hours/month**, which exceeds the limit. The fix is `DB_POOL_MIN_IDLE=0`, which needs a production config change, so it is not applied.

Projected usage is under 80 CU-hours only if idle connections are released. This is an assumption until measured.

## 3. Backup

Tested: encrypted backup, checksum verification, and isolated restore all pass. The scripts meet the requirements (AES-256, SHA-256, 14-day retention, mode 600 passphrase, no secrets logged).

Gaps:
- **Plaintext on disk during the run.** The dump is written unencrypted to a temp file in the backup folder before encryption. It is removed on exit, but it exists for the run's duration. Fix: pipe `pg_dump` into `openssl`.
- **Not scheduled.** No passphrase file exists, and the destination is not chosen.
- **Machine-dependent.** A local schedule runs only while the machine is on.
- **Disk.** `/` is 92% full, with 12 GB free.

## 4. Credentials

**Not secured.** The Neon tools return every password they generate into this conversation, so the trial owner password (rotated once) and the probe's read-only password were both exposed in transcripts. The probe's role has been deleted. The owner role's current password is in Secret Manager, and the previous version is disabled. But the current value has also appeared in a transcript.

Required: rotate the trial owner password through the Neon console, where the value doesn't pass through this session, and then store it in Secret Manager. This needs manual owner action. This session cannot complete it without exposing the new value.

## 5. Artifact Registry

Image `worker` in `finance-tracker-docker` (6 versions, the latest `6ea118f`, pushed 2026-12-19 07:49 UTC). No active Cloud Run service references it, since the worker service was deleted. It may be needed to roll back a worker that no longer exists, but that rollback path is not in use. Storage: the repo's per-package sizes are not reported by the API, and the repo total is shared with the 0.5 GiB free allowance. **Deletion recommendation: delete the worker package after the owner approves**, with a note that any rollback would need a rebuild from git.

## 6. Cost (realistic)

| Item | Estimate | Basis |
|---|---|---|
| Neon Free project | ₹0 | Free plan, no card |
| Neon compute | ₹0 if under 100 CU-h | 0.065 CU-h measured. Projection depends on idle connections (see section 2) |
| Neon storage | ₹0 | 11 MB of 1 GB |
| Neon network | ₹0 | 0.94 MB measured. 5 GB Free limit |
| Cloud Run (backend, frontend) | ₹0 expected | Existing services. Free tier; billing usage not readable here |
| GCP egress to Singapore | ₹0 expected | Under the 1 GiB account allowance for the trial. Ongoing traffic at scale would be billed at $0.12/GiB |
| Artifact Registry | ~₹0 | Small total. Shared 0.5 GiB free allowance |
| Secret Manager | ₹0 | Within 6 free active versions per billing account |
| Backup | ₹0 | Local disk; no cloud storage |

**Verified free-tier coverage:** Neon compute, storage, and network; Secret Manager.
**Estimates:** Cloud Run and GCP egress at production volumes; Neon compute with real backend traffic.
**Not verified:** billing account usage, which is not readable from this session.

No claim of a zero-cost guarantee is made.

## 7. Remaining blockers before any cutover

1. Verify compute with the backend running against Neon: confirm the Hikari idle connections are released and the compute suspends.
2. Rotate the trial owner credential through the Neon console, outside this session.
3. Create the backup passphrase file, choose the destination, and fix the plaintext-on-disk gap.
4. Install and verify the backup schedule.
5. Decide the `worker` image deletion (owner approval).
6. Decide what to do with the 6-hour Neon recovery window. Backups are the only long-term recovery path.

Production cutover, Cloud SQL deletion, paid upgrades, and new infrastructure all need separate explicit owner approval.
