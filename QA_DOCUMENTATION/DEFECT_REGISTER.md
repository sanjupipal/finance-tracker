# Defect Register

> Defects discovered during pre-deployment inspection and live E2E/API/security/performance QA cycles.

| ID | Severity | Component | Description | Status | Verification / Fix |
|---|---|---|---|---|---|
| QA-001 | Medium | `ApiTokenAuthFilter`, `docker-compose.yml`, `HealthController` | No `/api/v1/health` probe endpoint (`spring-boot-starter-actuator` not installed) and no Docker `healthcheck` directives on `backend`/`frontend` containers, making container readiness verification blind to boot/DB state. | Resolved | Added `HealthController` (`GET /api/v1/health` SQLite `SELECT 1`), exempted in `ApiTokenAuthFilter`, added Docker `healthcheck` directives; both containers reported `Healthy`. |
| QA-002 | Critical | `frontend/nginx.conf` | `location /assistant/` caused Nginx to issue a `301` redirect on `/assistant` to `http://localhost/assistant/` (dropping `:3000`), breaking direct browser navigation and reload of `/assistant` with `ERR_CONNECTION_REFUSED`. | Resolved | Changed to `location = /assistant/ask` + `absolute_redirect off;`, rebuilt frontend container; `/assistant` verified HTTP `200` on desktop & mobile. |
| QA-003 | High | `AssistantPage.tsx`, `chat.ts` | Submitting the first question on `/assistant` updated `conversationId` from the server response, triggering `useEffect` to immediately overwrite `history` with plain message rows and wipe `meta` (`routeType`, `appliedScope`, `metrics`, `citations`, `chart`), while `askAssistant` did not persist `conversationId` in `localStorage`. | Resolved | Persisted `conversationId` in `askAssistant`, added `skipReloadRef` in `AssistantPage.tsx`, rebuilt frontend & verified in Chrome E2E (`TYPE_A` badge, metrics, and ₹ figure remain rendered after query). |
