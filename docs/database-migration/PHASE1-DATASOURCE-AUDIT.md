# Phase 1: Datasource Configuration Audit

Date: 2026-12-19. No code changed in this phase.

## State found (uncommitted work from the previous session)

- `application.yml`: `DB_*` contract with `SPRING_DATASOURCE_*` fallback; Hikari min-idle 0, max 3, idle 180 s, max-lifetime 1500 s, keepalive 0; Spring Session cleanup cron disabled.
- `MePreferencesService`, `MeNotificationService`: nested-transaction pool deadlock removed.
- `ZeroIdlePoolTest`: new. Last test run (16:18) was older than the last source edit (16:19), so it did not count as verification.

## Production facts (read-only check, values not printed)

- Cloud Run `finance-tracker-backend`, `asia-south1`, `SPRING_PROFILES_ACTIVE=prod`.
- `SPRING_DATASOURCE_URL` uses the Cloud SQL socket factory. No `DB_*` or pool variables are set, so a deploy takes the `application.yml` pool defaults.
- Server is PostgreSQL 15.20. Tests use PostgreSQL 16.

## Findings

| # | Finding | Severity | Proposed change |
|---|---|---|---|
| F1 | `application-prod.yml` and `application-docker.yml` set url/username/password from `SPRING_DATASOURCE_*` only. They override the base file, so `DB_*` is silently ignored in the profiles that matter. | High | Use the same `DB_*` then `SPRING_DATASOURCE_*` order in both profile files. Add a test. |
| F2 | `AuthService.login`, `MeProfileService.updateName`, `AdminUserService.changeRole` are `@Transactional` and write a security event with `REQUIRES_NEW`: two connections per request. With max 3, three concurrent logins (including failed ones) stall for the 30 s connection timeout. | High | End the outer transaction before recording the event. Add a concurrency test on a small pool. |
| F3 | `StatementImportService.stageBytes` holds a connection across PDF parsing, OCR and optional AI fallback. | Medium | Not changed (larger refactor). Raise `DB_POOL_MAX_SIZE` if uploads cause timeouts. |
| F4 | `GET /api/v1/health` runs `SELECT 1`. Compose healthcheck or any uptime monitor polling under 5 minutes keeps Neon awake. | Medium | Document. Do not point monitors at it on Neon. |
| F5 | The Sources screen polls sync stats every 30 s while visible, which keeps Neon awake. | Low | Document. |
| F6 | With the cleanup cron off, expired session rows are never bulk-deleted. | Low | Document. Purge manually if the table grows. |

## Compatibility notes

- Cloud SQL: URL and credentials stay in environment variables; the socket factory is already in the jar. No code difference from Neon.
- Neon: JDBC URL needs `sslmode=require`; use the direct (non-pooled) host so Flyway works.
- Pushing to the `deploy` branch triggers a deploy, which would apply the new pool defaults to production.
