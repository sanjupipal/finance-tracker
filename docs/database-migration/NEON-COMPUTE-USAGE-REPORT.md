# Neon Compute Usage Report

Date: 2026-12-19 (UTC). Project `finance-tracker-migration-trial`, Free plan, 0.25 CU fixed.

## Measured usage (verified)

Source: `list_branches` counters for the default branch (`main`).

| Counter | Value (09:56 UTC) | Value (10:20 UTC) | Change during idle window |
|---|---:|---:|---:|
| `compute_time_seconds` | 238 | 238 | 0 |
| `active_time_seconds` | 936 | 936 | 0 |
| `data_transfer_bytes` | 942,584 | 942,584 | 0 |
| `written_data_bytes` | 0 | 0 | 0 |

These counters cover the whole trial (about 1 h 20 min of total activity: the restore, the benchmarks, and the diagnostic queries). They show the trial used about **936 s of active compute**, which is 0.26 hours.

## CU-hours (calculated, not billed)

Formula: CU-hours = compute size × active runtime.

- Trial to date: 0.25 CU × 936 s / 3600 = **0.065 CU-hours**. Free allowance: 100 CU-hours per month.
- Per active hour at 0.25 CU: **0.25 CU-hours**.
- Per 24 h if active the whole day: 6 CU-hours.
- Full month if active 24/7: 0.25 × 730 = **182.5 CU-hours**. Over the limit.

## Scenarios

The counters do not show what a real backend does, because the backend has not run against Neon. These scenarios are estimates. Each one assumes the backend is awake only while serving requests, plus the 5-minute suspend tail after each burst.

| Scenario | Assumption | Active time per day | CU-hours / month |
|---|---|---:|---:|
| A. Normal personal | 10 short sessions/day, ~1 min each, each followed by a 5-min tail | ~2 min of work + 50 min tail ≈ 1 h | ~7.5 |
| B. Frequent daily | 30 sessions/day, ~2 min each, 5-min tail | ~3 h | ~22 |
| C. Heavy | Continuous use 2 h/day plus tails | ~3–4 h/day | ~30–35 |

Every scenario is under 80 CU-hours. **These are assumptions, not measurements.**

## The real risk: idle connections

The backend's Hikari pool keeps `minimum-idle: 2` connections open. If those connections stay open, the compute never suspends, and usage is 182.5 CU-hours/month, which exceeds the Free limit. Mitigation options:

1. Set `DB_POOL_MIN_IDLE=0` on the backend. Hikari then closes idle connections, and the compute can suspend. Cost: a new connection (about 0.5 s) on the first request after idle.
2. Lower `idle-timeout` so connections close sooner.

Neither change has been applied. The backend has no Neon-side configuration yet, and production config must not change without approval.

**Measured:** no. The backend was not run against Neon, so I cannot confirm that `minimum-idle: 2` keeps the compute awake.

## Verdict

- Verified: the trial used 0.065 CU-hours. The Free allowance is far from exhausted by testing.
- Verified: the compute suspends after 5 minutes idle, and idle time accrues no compute.
- Not verified: real application usage. Projected usage is under 80 CU-hours only if the backend's idle connections are released.
- Cannot be confirmed here: the Neon Console's usage view. The consumption API is paid-plan only.

> **Correction (later on 2026-12-19):** a real backend test showed the compute suspends even with two idle connections open. See `PHASE3-4-COMPATIBILITY-RESULTS.md`.
