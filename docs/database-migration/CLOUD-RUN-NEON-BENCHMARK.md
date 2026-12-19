# Cloud Run to Neon Benchmark

Date: 2026-12-19. Non-production only. Target: Neon trial project (Singapore, PostgreSQL 15.20, Free plan). Probe: temporary Cloud Run service in `asia-south1`, now deleted. Production (Cloud SQL, `finance-tracker-backend`, `finance-frontend`) was not touched.

## 1. Test architecture

A temporary Java 17 probe (plain JDK HTTP server, HikariCP 5.1.0, PostgreSQL JDBC 42.7.5, no Spring) ran as a private Cloud Run service. Each request ran a bounded test and returned JSON timings. Calls came from this machine with a Google identity token.

Queries ran against `ft_bench_synthetic` (10,000 synthetic transactions) through the read-only role `bench_reader`. No writes.

## 2. GCP configuration

| Setting | Value |
|---|---|
| Region | `asia-south1` |
| Min / max instances | 0 / 1 |
| CPU / memory | 1 vCPU / 512 MiB |
| Request timeout | 120 s |
| Concurrency | 4 |
| Invocation | Authenticated only (unauthenticated → 403) |
| Service account | `bench-probe`, no project roles |

## 3. Neon configuration

| Setting | Value |
|---|---|
| Region | `aws-ap-southeast-1` (Singapore) |
| PostgreSQL | 15.20 |
| Plan | Free (`free_v3`) |
| Compute | 0.25 CU fixed |
| Suspend timeout reported | `0` (see section 9) |
| Connection | Direct and pooled hosts, `sslmode=require` |

## 4. Connection method

Direct host for the connectivity and cold-start tests. Pooler host for the pool comparison.

## 5. DNS, TCP and TLS timings (from Cloud Run)

| Step | Median | Max |
|---|---:|---:|
| DNS (10 samples; first lookup 263 ms p95, then cached) | 0.0 ms | 263 ms |
| TCP connect | 62.9 ms | 68 ms |
| JDBC connect (TLS + auth, not split) | 534 ms | 1,644 ms |
| First query (`SELECT 1`) | 63 ms | 77 ms |
| Total connection + first query | 721 ms | 2,116 ms |

TLS and auth are inside the JDBC figure. The probe does not time them separately.

## 6. Warm connection timings

Covered by section 5. JDBC connect median 534 ms and p95 about 1.6 s (n = 10). Treat p95 as a rough figure at this sample size.

## 7. Cold-start timings

| Scenario | Result |
|---|---|
| Cloud Run cold request (instance scaled to zero, ~16 min idle) | Client 1,524 ms. Warm `/ping` 88–136 ms. Added ~1.4 s |
| First DB connect on that new instance | JDBC 1,696 ms, first query 81 ms |
| Neon wake after 7 min idle, Cloud Run instance still warm | JDBC 525 ms, same as warm (521 ms). **No wake-up penalty visible** |
| Neon state after 10 min idle | Still reports `active`; `started_at` unchanged (see section 9) |

The earlier local test showed a 1.1 s cold connect after 330 s idle. The Cloud Run tests did not reproduce it. Neon wake-up is **not established** by these measurements.

## 8. Query benchmark results (warm, n = 30 per query)

| Query | Median | P95 | Max | Errors |
|---|---:|---:|---:|---:|
| `SELECT 1` | 63.4 ms | 64.1 ms | 65.9 ms | 0 |
| Read user | 63.5 ms | 66.4 ms | 68.1 ms | 0 |
| Read transaction page (50 rows) | 63.9 ms | 65.9 ms | 68.5 ms | 0 |
| Dashboard aggregate | 66.1 ms | 67.0 ms | 75.6 ms | 0 |
| Monthly totals | 66.9 ms | 67.7 ms | 68.9 ms | 0 |
| Category grouping | 66.6 ms | 70.1 ms | 75.1 ms | 0 |
| Date-range filter (90 days) | 63.7 ms | 66.6 ms | 66.6 ms | 0 |

Most of each figure is the round trip from Cloud Run (asia-south1) to Neon (Singapore). The database work is a few milliseconds.

## 9. Pooling comparison

20 concurrent logical requests, 40 total, HikariCP maximum 3, minimum idle 0.

| Mode | Wall | Pool wait median / P95 / max | Query median | Errors |
|---|---:|---|---:|---:|
| Direct | 2,929 ms | 759 / 1,948 / 2,016 ms | 64 ms | 0 |
| Neon pooler | 2,892 ms | 741 / 1,892 / 1,954 ms | 62 ms | 0 |

Pool wait is dominated by new connection setup (about 530 ms each) serialized through 3 connections. Both modes perform about the same here. The pooler mattered less than expected.

## 10. Error rates

0 errors in every controlled test: connectivity (10 + 1 + 3 samples), warm queries (7 × 30 + 7 × 3), pooling (2 × 40). Failures under load or from suspended compute were not seen.

## 11. Cost calculations

Cloud Run usage in this test is small: roughly 60 requests, each a few seconds of CPU at 1 vCPU and 512 MiB. That is well under the free allowances of 180,000 vCPU-s and 360,000 GiB-s per month. Estimate: ₹0 for all three usage scenarios below. **The billing account's actual usage was not readable from this session**, so this is an estimate.

| Item | Normal | Frequent daily | Heavy |
|---|---|---|---|
| Cloud Run | Free tier | Free tier | Free tier at estimated usage |
| GCP egress to Singapore (≈ a few KB per query) | < 1 GiB, free if the account allowance is unused | Same | ~$0.12/GiB above 1 GiB (verified) |
| Neon compute | Free plan, see section 12 | Same | Same |
| Neon storage (11 MB of 1 GB) | ₹0 | ₹0 | ₹0 |
| Neon egress (5 GB/month limit) | ₹0 | ₹0 | ₹0 |

**Potential billable cost found:** none under verified free allowances. The Neon Free plan requires no card, so it cannot bill automatically.

## 12. Free-tier consumption

- **Neon compute:** the Free limit is 100 CU-hours per project per month. A 0.25 CU compute running for a full month is about **182.5 CU-hours**, which exceeds the limit. Whether it runs all month depends on suspension, and suspension is **not confirmed** (see below). Neon's usage counters read 0 at the last check, and the consumption API is paid-plan only.
- **Neon storage:** 11 MB of 1 GB.
- **Cloud Run:** inside the free tier by the estimates above.

## 13. Bottlenecks

1. **Round trip to Singapore.** Every query costs about 60 ms of network time. A page with 10 sequential queries adds about 0.6 s. Batching queries or running them in parallel per request would help.
2. **Connection setup.** Each new connection costs about 530 ms (TLS and auth). Keep connections warm in the app.
3. **Cold starts.** A new Cloud Run instance adds about 1.4 s, plus about 1.2 s for the first database connection on that instance (JVM first-use is included here, so this figure is not pure Neon).
4. **Suspension behavior.** Unresolved. Neon's compute is reported `active` after 10 minutes idle, and the suspend interval cannot be changed on this account (HTTP 412, "modifying the suspend interval is not permitted").

## 14. Optimization recommendations

- Batch queries per request and avoid N+1 patterns.
- Use a small, fixed Hikari pool with `minimumIdle` ≥ 1 on the backend, so a request rarely pays connection setup.
- Set `prepareThreshold=0` only if the pooler is used (pgbouncer transaction mode). Direct connections keep prepared statements.
- Keep the backend's Cloud Run minimum instances at 0 unless latency demands otherwise. Minimum instances are a paid cost.
- Verify suspension before production, by checking Neon's compute state over 24–48 hours and confirming CU-hour usage.

## 15. Cleanup confirmation

Deleted and verified absent:

| Resource | Status |
|---|---|
| Cloud Run service `bench-neon-probe` | Deleted. Services now: `finance-tracker-backend`, `finance-frontend` |
| Artifact Registry package `bench-probe` | Deleted |
| Secret `neon-bench-reader-url` (and its IAM binding) | Deleted. Secrets now: `finance-db-password`, `neon-finance-trial-direct-url` |
| Service account `bench-probe` | Deleted |
| Neon role `bench_reader` | Deleted (`pg_roles` count = 0) |
| Local image and `/tmp/bench-probe` | Removed |

Kept (not temporary): the Neon trial project, `finance_tracker_trial`, `ft_bench_synthetic`, and the Secret Manager secret `neon-finance-trial-direct-url`.

Not changed: Cloud SQL, production Cloud Run services and their env vars and secrets, the production database, traffic.

**Found, not cleaned up:** the Artifact Registry repo `finance-tracker-docker` still holds `worker` (left from before the worker service was removed), plus `backend` and `frontend`. Removing `worker` needs your approval.

## 16. Production suitability

**CONDITIONAL / NOT YET.** Latency is workable for a personal app, but the decision depends on items that are not resolved:

| Target | Result | Verdict |
|---|---|---|
| Warm connection (P50 / P95) | 534 ms / ~1.6 s (n = 10) | Workable, but needs connection reuse |
| Warm simple query < 150 ms | 63 ms | Met |
| Dashboard aggregate < 250 ms | 66 ms | Met |
| Cold start | Cloud Run 1.4 s + DB connect 1.2 s | Report only |
| Connection failures = 0 | 0 | Met |
| Data integrity 100% | Read-only tests; no writes. Post-test row counts not re-checked | Partly verified |
| Neon storage within Free | 11 MB of 1 GB | Met |
| Neon compute within Free | Possibly exceeded (182 CU-h if always on) | **Not verified** |
| Production impact | None | Met |
| Unexpected infrastructure charges | None under verified allowances; billing not readable | Met, estimate only |

**Blocking for production:**
1. Neon compute: confirm whether the endpoint suspends and whether usage stays under 100 CU-hours. Check Neon's usage after 24–48 hours.
2. Recovery: Neon Free keeps 6 hours of history. Encrypted `pg_dump` backups remain the only long-term recovery path, and the scheduled backup is not installed.
3. Credential exposure: the trial credentials appeared in conversation history.

Production migration, Cloud SQL deletion, and any paid Neon plan need separate explicit approval.
