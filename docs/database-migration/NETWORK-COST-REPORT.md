# Network Cost Report: Cloud Run (GCP asia-south1) → Neon (AWS Singapore)

Status: pricing verified 2026-12-19 from official pages. No traffic was measured, because no Neon connection exists yet.

## Pricing (verified)

Source: https://cloud.google.com/vpc/network-pricing (Premium Tier, default).

Traffic from `asia-south1` to the internet, destination **Asia excluding Korea and Indonesia** (Singapore is in this band):

| Tier | Rate |
|---|---|
| First 1 GiB per month (account) | **Free** |
| 1 GiB – 1,024 GiB | **$0.12 / GiB** |
| 1,024 GiB – 10,240 GiB | $0.11 / GiB |
| 10,240 GiB and above | $0.085 / GiB |

Standard Tier is not the default and was not assumed. The 1 GiB free allowance is **per account**, shared across all internet egress from all projects on the account. Other projects may already use it.

Source note: Neon runs on AWS, so the GCP side is billed as internet egress. Same-region traffic to Google services is free, but Neon is not a Google service.

## Traffic estimate

The database is 11 MB, so per-request traffic is small. These figures are **estimates**, not measurements.

| Scenario | Assumption | Egress/month (estimate) | Cost (above free GiB) |
|---|---|---:|---:|
| Normal | ~2 users, ~500 queries/day, ~5 KB average result | ~0.1 GiB | $0 |
| Heavy | ~5× normal, plus Gmail sync writes | ~0.5 GiB | $0 |
| Maximum | 20× normal, large statement imports (143 rows today) | ~3 GiB | ~$0.24 |

Query results scale with rows returned, not database size. A full 11 MB dump moved once per migration is ~0.01 GiB. Daily backup dumps leave the database, but they go to the owner's machine, not to GCP. See `BACKUP-AND-RECOVERY-PLAN.md`.

Egress that stays on GCP is excluded. Cloud Run ↔ Artifact Registry in the same region is verified free (artifact-registry pricing page). Cloud Run ↔ Secret Manager and Cloud Run ↔ Cloud SQL same-region charges were not verified here.

**Estimated monthly network cost: $0 in normal and heavy use. Worst case about $0.24/month.** This is an estimate; it is not verified against billing data.

## Neon-side egress

Neon Free includes **5 GB egress per project per month**. The estimates above are far below that. Neon egress is counted separately from GCP's charge.

## Latency

**NOT TESTED.** No Neon connection exists. Expected round-trip for Mumbai → Singapore is typically tens of milliseconds, but that is not verified here. Each request may cost several round trips (JDBC, pool, auth). Measure before cutover:
- Cold connection time from Cloud Run asia-south1 to Neon Singapore.
- Warm query round-trip.
- Cold start after 5 min idle.

Compare against the current Cloud SQL path. Cloud SQL is in the same region as Cloud Run, so it currently has no cross-cloud hop.

## Summary

| Item | Result |
|---|---|
| Verified GCP egress rate | $0.12/GiB above 1 GiB free (Asia band) |
| Estimated monthly network cost | $0 normal/heavy; ~$0.24 worst case |
| Risk | Owner's account free GiB may already be used by other projects; check GCP billing |
| Latency | NOT TESTED |

## GO / NO-GO

**Network cost: GO.** The cross-cloud path costs almost nothing at this data size. The real network risk is **latency and cold starts**, which are not yet measured. That is a blocker for cutover, not for a trial.

## Recommendation

1. Check account-level egress usage in GCP billing before cutover. The free GiB is shared across the account.
2. Measure latency and cold start in a non-production trial (Phase 7).
3. Do not switch production traffic until the trial passes.
