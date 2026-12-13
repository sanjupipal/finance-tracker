# QA Test Strategy & Execution Plan

1. **Automated Unit, Slice & MockMvc Suite:** JUnit 5 + Spring Boot Test (`57` tests across `17` suites) + Vitest (`11` tests) + Checkstyle + ESLint.
2. **Real Deployed Environment:** Build and launch both Docker containers (`docker compose up -d --build`) with isolated volume persistence (`finance_data`), verify container health, migrations `V1`–`V15`, and restart persistence.
3. **Real Headless Chrome Browser E2E (`tests/e2e/` via `playwright-core` + `/usr/bin/google-chrome`):**
   - Visit all 13 React routes on `http://localhost:3000` at 5 viewports (`1920x1080`, `1366x768`, `768x1024`, `390x844`, `360x800`).
   - Verify zero uncaught page errors, zero console errors, zero unexpected HTTP >=400 network failures, no horizontal overflow on mobile viewports, working navigation, refresh/deep-link, and browser back/forward.
   - Execute full interactive E2E user journeys (create/search/split/delete transaction, SMS & CSV import, review queue approve, bills create/mark-paid, budget envelope creation, settings export, and Hybrid RAG assistant queries with citations).
4. **Live API, DB Integrity, Security & Performance Suite (`tests/api/`, `tests/security/`, `tests/performance/`):**
   - Exercise every major REST endpoint on live `:8080` / `:3000`, verify invalid inputs (400/422), XSS/SQLi/prompt-injection resilience, token auth mode (`APP_AUTH_MODE=token`) isolation check, latency (`p95`), and concurrency stress test.
5. **Defect Loop:** Log every defect in `DEFECT_REGISTER.md`, fix root cause, add regression test, rebuild, redeploy, and re-verify.
