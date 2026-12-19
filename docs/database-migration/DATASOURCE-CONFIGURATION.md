# Datasource Configuration

One jar serves Cloud SQL, Neon and local PostgreSQL. The provider is chosen by environment variables only.

## Connection variables

| Variable | Fallback | Notes |
|---|---|---|
| `DB_URL` | `SPRING_DATASOURCE_URL` | JDBC URL. Takes priority when both are set, in every profile |
| `DB_USERNAME` | `SPRING_DATASOURCE_USERNAME` | |
| `DB_PASSWORD` | `SPRING_DATASOURCE_PASSWORD` | Supply from Secret Manager on Cloud Run |

| Target | `DB_URL` shape |
|---|---|
| Cloud SQL (Cloud Run) | `jdbc:postgresql:///<db>?cloudSqlInstance=<project:region:instance>&socketFactory=com.google.cloud.sql.postgres.SocketFactory&cloudSqlRefreshStrategy=lazy` |
| Neon | `jdbc:postgresql://<direct-host>/<db>?sslmode=require` (direct host, not `-pooler`, so Flyway works) |
| Local | `jdbc:postgresql://localhost:5432/finance_tracker` |

`docker-compose.yml` passes only the `SPRING_DATASOURCE_*` names into the container.

## Pool variables (HikariCP)

| Variable | Default |
|---|---|
| `DB_POOL_MAX_SIZE` | 3 (per instance) |
| `DB_POOL_MIN_IDLE` | 0 |
| `DB_POOL_IDLE_TIMEOUT_MS` | 180000 (Hikari ignores values under 10000) |
| `DB_POOL_CONNECTION_TIMEOUT_MS` | 30000 |
| `DB_POOL_MAX_LIFETIME_MS` | 1500000 |
| `DB_POOL_KEEPALIVE_TIME_MS` | 0 (off) |

Spring Session's timed cleanup is off (`spring.session.jdbc.cleanup-cron: "-"`).

## Rules for a pool of 3

- A request must not need two connections: do not call a `REQUIRES_NEW` method from inside a transaction. `SmallPoolConcurrencyTest` covers the known paths.
- Statement upload holds one connection during PDF parsing, OCR and AI fallback. Raise `DB_POOL_MAX_SIZE` if other requests time out during uploads.

## Keeping Neon suspended

- Do not point an uptime monitor at `/api/v1/health`: it queries the database.
- The Sources screen polls every 30 s while visible, which keeps the compute awake.
- Expired session rows are no longer bulk-deleted; purge `spring_session` manually if it grows.

## Deployment

Pushing to the `deploy` branch deploys. Production sets no pool variables, so the next deploy changes its pool from max 10 / min-idle 2 to max 3 / min-idle 0. To roll back the pool only, set `DB_POOL_MAX_SIZE=10` and `DB_POOL_MIN_IDLE=2`.
