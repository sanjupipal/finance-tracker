# Phase 3 and 4: Compatibility, Connection Release and Reconnection

Date: 2026-12-19 (UTC). One jar (SHA-256 `e5eed1db7ef21a4b…`), `prod` profile, configured only through `DB_*`. Run from a developer machine.

## Phase 3: compatibility

| Target | Server | Flyway | Read/write flow | Result |
|---|---|---|---|---|
| PostgreSQL 15 container (Cloud SQL stand-in) | 15.20 | 28 applied from empty | register, login, settings, transactions | PASS |
| Neon trial, restored copy | 15.20 | 28 validated, none pending | health only (no writes) | PASS |
| Neon trial, `ft_bench_synthetic` | 15.20 | disabled (schema-only restore) | register, login, settings, transactions | PASS |
| **Real Cloud SQL instance** | | | | **NOT TESTED** |

- Real Cloud SQL was left out to avoid connecting a local build to live data. Production connects through the socket factory, which these runs did not exercise.
- `GET /api/v1/dashboard/summary` without `yearMonth` returns 400 (required parameter; the script was corrected for the later runs).

## Phase 4: release, suspension, reconnection

Suspension was detected from `pg_postmaster_start_time()`: a new value after the idle window means the compute restarted.

| Run | Idle | Pool after idle | Compute suspended | First request after idle | Errors |
|---|---|---|---|---|---|
| Neon, new defaults (min-idle 0) | 8 min | 0 connections | Yes | 200 in 1.61 s, then 0.42 s | 0 |
| Neon, `DB_POOL_MIN_IDLE=2` | 8 min | 2 connections | **Yes** | 200 in 1.42 s, then 0.39 s | 0 (2 dead-connection warnings) |
| PostgreSQL 15, then `docker restart` | 4 min | 0 connections | n/a | 200 in 0.03 s | 0 |

- With min-idle 0 the connection closed 3.5 min after its last use (`idleTimeout`), and none was opened until the next request. So no timer in the app touches the database when idle.
- The login session still worked after suspension and after the restart.

## Correction to earlier reports

`NEON-COMPUTE-USAGE-REPORT.md` and `NEON-SUSPENSION-DIAGNOSTIC.md` expected `minimum-idle: 2` to keep the compute awake. In this test it did not: Neon suspended with two idle connections open and closed them.

Not tested: beyond `max-lifetime` (25 min here), Hikari replaces retired connections to keep `minimum-idle`, which would wake a suspended compute. min-idle 0 avoids that.

## Still not measured

- Latency and behaviour from Cloud Run (`asia-south1`) to Neon (Singapore). The timings above are from a developer machine.
- Monthly compute under real traffic.

## Cleanup

Three test users and their rows deleted from `ft_bench_synthetic`; local container and logs removed. The restored copy still shows 28 migrations and 2 users.
