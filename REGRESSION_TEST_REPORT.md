# Regression Test & Live Deployment Report

**Date:** 2026-12-12  

---

## 1. Automated Test, Lint & Build Verification (Post-Final-Edit)

| Gate | Command | Result | Observed Output |
|---|---|---|---|
| **Backend Tests, JaCoCo & Checkstyle** | `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 42s`, `suites=18 total=59 failures=0 errors=0 skipped=0`, `:test`, `:jacocoTestReport`, `:checkstyleMain`, `:checkstyleTest` all passed |
| **Frontend Lint (ESLint)** | `cd frontend && npm run lint` | **PASS** | `eslint .` exited `0` (`0` errors) |
| **Frontend Unit Tests (Vitest)** | `cd frontend && npm test` | **PASS** | `Test Files 1 passed (1)`, `Tests 14 passed (14)` (`tests/api.test.ts` including new `ApiResponse` envelope unwrap & structured error test) |
| **Frontend Typecheck & Production Build** | `cd frontend && npm run build` | **PASS** | `tsc -b && vite build` exited `0` (`206 modules transformed`, `650ms`) |

---

## 2. Live Docker Deployment & Endpoint Verification

Executed `docker compose up -d --build` (exited `0`, `Duration: 1m35s`):
- `finance-tracker-backend`: **Up (healthy)** on `:8080`, `Started FinanceTrackerApplication in 6.929 seconds`, `Database version: 3.45.1`, Hibernate `ddl-auto: validate` + Flyway `V17` applied cleanly.
- `finance-tracker-frontend`: **Up (healthy)** on `:3000` (`nginx/1.31.11`), `HTTP/1.1 200 OK`.

### Live HTTP Contract Probes Observed
- `GET http://127.0.0.1:8080/` → `200`: `{"success":true,"message":"OK","data":{"frontendUrl":"http://localhost:3000","health":"/api/v1/health","apiBase":"/api/v1","service":"finance-tracker-ai","status":"UP"},"timestamp":"..."}`
- `GET http://127.0.0.1:3000/api/v1/health` → `200`: `{"success":true,"message":"OK","data":{"status":"UP","db":"UP"},"timestamp":"..."}`
- `GET http://127.0.0.1:3000/api/v1/dashboard/overview` → `200`: `{"success":true,"message":"OK","data":{"period":...,"summary":{"priorPeriodRefunds":0.00,"expense":1189.16,...}}}`
- `GET http://127.0.0.1:3000/api/v1/credit-cards/nonexistent-id` → `404`: `{"success":false,"message":"Credit card not found: nonexistent-id","error":{"code":"NOT_FOUND","details":["Credit card not found: nonexistent-id"]},"timestamp":"..."}`

---

## 3. Environment Boundaries (`NOT TESTED`)

- Live Google OAuth token exchange & live OpenRouter / OpenCode LLM inference require external credentials/daemons and remain structurally verified / mock-tested (`app.ai.provider=none` in automated suite).
