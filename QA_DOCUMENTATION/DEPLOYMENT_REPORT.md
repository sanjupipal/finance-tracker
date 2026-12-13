# Deployment Report

> **Deployed Date:** 2026-12-11 / 2026-12-12 · **Target:** Local Docker Engine (`29.9.3`) via `docker-compose.yml`

## 1. Deployed Stack Status
| Container | Image | Host Port -> Container Port | Health Status | Probe |
|---|---|---|---|---|
| `finance-tracker-frontend` | `fnc-app-frontend:latest` (`nginx:alpine`) | `0.0.0.0:3000->80/tcp` | **Healthy** | `wget -q --spider http://127.0.0.1/` |
| `finance-tracker-backend` | `fnc-app-backend:latest` (`eclipse-temurin:17-jre-jammy`) | `0.0.0.0:8080->8080/tcp` | **Healthy** | `GET /api/v1/health` (`{"status":"UP","db":"UP"}`) |

- **Deployed URLs:**
  - Primary Web Application: `http://localhost:3000`
  - Direct Backend REST API: `http://localhost:8080`
- **Persistence Volume:** Named Docker volume `finance_data` mounted at `/app/data/finance-tracker-ai.db`.
- **Database Schema State:** Flyway successfully validated and migrated clean container DB through `V15`.

## 2. Verification & Restart Persistence Evidence
1. **Health Check:** `GET http://localhost:3000/api/v1/health` -> HTTP `200`, `{"db":"UP","status":"UP"}` (`8.1ms`).
2. **Nginx Reverse Proxy:** Verified `/api/*` and exact `/assistant/ask` proxy to `finance-tracker-backend:8080`, while SPA route `/assistant` serves `index.html` cleanly (`HTTP 200`, no `301` port-stripping redirect).
3. **Security Headers:** Verified `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` on SPA responses plus `Cache-Control: no-store` on `/api/` responses.
4. **Log Audit:** `docker compose logs backend` scanned — zero `ERROR`, `Exception`, or startup `WARN` entries observed.
5. **Restart Persistence:** Executed `docker compose restart backend`; container returned to `Healthy` in `11s` and retained browser-imported transaction `PLAYWRIGHT_BAKERY` (`1` row verified via `/api/v1/transactions/search`).

## 3. Rollback & Recovery Procedure
- Stop stack cleanly (preserves DB volume): `docker compose down`
- Rebuild after hotfix: `docker compose up -d --build --wait`
- Export pre-change JSON backup via API (`GET /api/v1/settings/export`) or snapshot Docker volume `finance_data`.
