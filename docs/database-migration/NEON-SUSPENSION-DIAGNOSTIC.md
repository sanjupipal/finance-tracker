# Neon Suspension Diagnostic

Date: 2026-12-19 (UTC). Project `finance-tracker-migration-trial` (Singapore, PostgreSQL 15.20, Free). Production not touched.

## Compute configuration

| Item | Value |
|---|---|
| Endpoint | `ep-polished-wave-bi3z48cl` (read-write), one per branch |
| Autoscaling min / max | 0.25 / 0.25 CU (fixed) |
| `suspend_timeout_seconds` | `0` (reported) |
| Suspend interval change | Rejected: "modifying the suspend interval is not permitted on this account" (HTTP 412) |
| Branches | 1 (`main`, default, primary) |
| Read replicas / secondaries | None (`size` min 1, max 1; `allow_readable_secondaries` false) |
| Logical replication | Disabled |

## Sessions and clients (before the idle test)

From `pg_stat_activity` (last check before the window, 09:56 UTC):
- Neon-internal only: `compute_ctl` monitors (`compute_activity_monitor`, `compute_liveness_monitor`, `startup_db_scan`), `pgbouncer` pooler sessions, and one MCP query session that was my own check.
- No application clients. No Cloud Run service was connected (the probe was deleted). No periodic jobs in the trial.

Backend review (`Backend/src/main/resources`): no `@Scheduled` jobs and no keepalive or ping queries exist in the application code. The Hikari defaults in `application.yml` set `minimum-idle: 2`, so a running backend keeps two connections open. That would keep compute active during idle periods. The trial did not run the backend, so this has not been measured.

## Observations

| Time (UTC) | Event | Neon state |
|---|---|---|
| 09:49:59 | Last client activity before the diagnostic | — |
| 09:56:17 | Compute `suspended_at` recorded | `idle` |
| 09:56:21 | My diagnostic query reconnected the compute | `active` (`started_at` 09:56:21) |
| 09:56:31 | Last activity from my next query | — |
| 10:01:32 | Compute `suspended_at` recorded, 5 min 1 s after last activity, no clients | `idle` |
| 10:07:05 | Checked: suspended, no clients | `idle` |
| 10:23:29 | Checked at about 27 min idle | `idle` (`suspended_at` 10:01:32) |

Branch counters at 10:20 UTC: `active_time_seconds` 936, `compute_time_seconds` 238, `data_transfer_bytes` 942,584. These were the same values at 09:56 UTC and at 10:20 UTC, so no compute time accrued during the idle window.

## Explanation of the earlier "still active" reading

The earlier benchmark report said the endpoint still read `active` after 10 minutes idle. That reading is **not reproduced**. In the controlled window, the compute suspended 5 minutes after its last activity. Two likely explanations, neither confirmed:
1. Something reconnected shortly before the 10-minute check. The Cloud Run probe was on its last requests before deletion, and the Neon API check was made at a time close to that activity.
2. The `last_active` timestamp and the `active` state can lag. The earlier check was made about 6 minutes after the final probe request, so it may have caught the compute before it suspended.

The controlled test shows the documented behavior: suspension at 5 minutes, with no compute time accrued while idle.

## Conclusion

- Automatic suspension at 5 minutes is **verified** in one controlled test (10:01:32, 5 min 1 s after the last activity).
- Compute is **not** billed while suspended, as shown by the unchanged branch counters.
- The earlier "active after 10 minutes" observation is **not reproduced** and is explained only partially.

## Still open

- Whether a backend with `minimum-idle: 2` keeps compute awake. Test this with a real backend connection before any production decision.
- Whether the browser or other clients keep a connection open. Not tested.

> **Correction (later on 2026-12-19):** a real backend test showed the compute suspends even with two idle connections open. See `PHASE3-4-COMPATIBILITY-RESULTS.md`.
