# Neon Feasibility Report

Status: research only, 2026-12-19. No Neon account, project, or plan was created or changed.

## Candidate region

**Singapore (`aws-ap-southeast-1`)**, the region requested. Neon's region page lists it, hosted on AWS. Mumbai (`aws-ap-south-1`) is **not listed**, so Singapore is the closest available option.

Cross-cloud path: Cloud Run (GCP asia-south1, Mumbai) → Neon (AWS Singapore). The request crosses clouds over the public internet. See `NETWORK-COST-REPORT.md`.

## PostgreSQL version compatibility

| Item | Source | Result |
|---|---|---|
| Supported versions | neon.com docs (postgres-versions), read 2026-12-19 | **14, 15, 16, 17, 18, 19** |
| Default for new projects | same | **18** |
| Production version | `inventory` | **15.20** |

**Recommendation:** when creating the project, select **PostgreSQL 15** to match production exactly. Creating it on the default (18) would mean a major-version jump at the same time as the provider change. Two changes at once make a failure harder to diagnose.

Neon-specific constraint: `pg_dump`/`pg_restore` restores into a server of the same or newer major version. Dumping PG18 with a PG15 server works, but the dump contains a `transaction_timeout` setting that PG15 rejects. To avoid that, use a PG15-matching client (`pg_dump` 15) for the production dump. The local test used the PG18 client and the restore ignored the one error.

## Storage

| Item | Value |
|---|---|
| Neon Free storage per project | **1 GB** (`1 GB/project`, neon.com/pricing) |
| Production database size | **11 MB** |
| Used | **~1.1%** of the limit |
| Owner-defined headroom rule | 20% free, i.e. up to 0.8 GB used |
| Result | **Passes** with very large margin |

Growth: the largest tables total under 250 kB today. Storage is not a constraint at current volumes, even with several years of growth at household scale.

## Connection limits and compute

| Item | Value | Source |
|---|---|---|
| Pooled connections | up to **10,000 per compute** | neon.com/pricing |
| Direct connection limit | Not verified for the Free plan | — |
| Application pool | Hikari max 10 per Cloud Run instance | `application.yml` |
| Compute allowance | **100 CU-hours per project per month** | neon.com/pricing |

Pool sizing: Cloud Run's max instance count is unset in the current config. The default max (commonly 100) was not verified in this session. If it is 100, the worst case is 100 instances × 10 connections = 1,000 direct connections. That is well under the pooled limit, but **direct** connections on Neon's free tier are not verified. Use Neon's **pooled** endpoint for the application and the direct endpoint only for migrations.

Compute usage: 100 CU-hours is the limit. Actual usage depends on the compute size Neon assigns and how long it runs. The app is used by two people, so active hours are likely a small fraction of the month. This must be measured after a real trial. It is **not verified**.

## Scale-to-zero and cold starts

- Neon Free always suspends compute after **5 minutes idle**. This can't be turned off on the Free plan (neon.com/pricing).
- First request after suspension pays a wake-up delay. The delay is **not measured**.
- Hikari reconnects automatically, but the first request after idle may time out if `connection-timeout` is too short. Current value: 30 s, which should cover a typical wake-up. Measure before cutover.

## Free-tier limits that matter

| Limit | Value | Impact |
|---|---|---|
| Storage | 1 GB per project | Not a constraint at 11 MB |
| Egress | **5 GB per project per month** | See `NETWORK-COST-REPORT.md` |
| Compute | 100 CU-hours per project per month | Measure during trial |
| **History window (PITR)** | **6 hours**, 1 GB limit | **Major risk.** Cloud SQL keeps ~7 days. See `BACKUP-AND-RECOVERY-PLAN.md` |
| Manual snapshots | **1** | Not enough for retention; use `pg_dump` backups instead |
| Projects | 100 | Not a constraint |
| Card required | No | Free signup |

## Verification status

| Check | Status |
|---|---|
| Neon region available | Verified (Singapore listed) |
| PostgreSQL 15 supported | Verified (14–19 listed) |
| Storage headroom | Verified (11 MB vs 1 GB) |
| Latency Cloud Run → Neon Singapore | **NOT TESTED**: requires a Neon connection |
| Compute usage on Free | **NOT TESTED**: requires a trial project |
| Cold-start time | **NOT TESTED** |
| Direct connection limit on Free | **NOT VERIFIED** |

## Decision

Neon Singapore on PostgreSQL 15 is technically feasible on storage, version, and connection limits. Three things are not verified: latency, compute usage, and cold starts. None of these can be checked without creating a Neon account and project, which requires owner approval. See `GO/NO-GO` in `NETWORK-COST-REPORT.md`.
