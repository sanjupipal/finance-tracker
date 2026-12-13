# 09. End-to-End Test Report

## 1. Backend Full Suite & Spring MockMvc E2E
- **Command**: `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`
- **Observed Result**: **`BUILD SUCCESSFUL`** — **78 tests run, 0 failed, 0 skipped** across all 26 unit, repository, service, accuracy, concurrency, RAG, performance, and Spring Boot MockMvc E2E classes (`ReconciliationAndWorkflowE2eTest`, `FinancePlatformE2eTest`, `RedesignIntegrationTest`). Checkstyle (`main` & `test`) and JaCoCo passed with 0 errors. -> **PASS**.

## 2. Frontend React UI Workflow Tests (`vitest` + `jsdom` + ESLint + TypeScript)
- **Command**: `cd frontend && npm run lint && npm test && npm run build`
- **Observed Result**: ESLint `0` errors; `vitest run` **16 / 16 PASS** (`15` API contract tests + `StatementWizard` `jsdom` E2E test walking Upload -> `422 PDF_PASSWORD_REQUIRED` modal -> Unlock -> `FAILED` commit button block -> Bank override `PATCH` -> `Credits` filter -> `Confirm & Import` -> Completion card); `tsc -b && vite build` succeeded in `1.25s`. -> **PASS**.

## 3. Live Docker Nginx End-to-End Smoke Verification (`http://localhost:3000`)
- Verified `GET http://localhost:3000/` (`200`), `POST /api/v1/statements/upload` (`201`, Dec->Jan CSV reconciled `PASSED` to `2025-12-28` / `2026-01-03`), `POST /confirm` on unbalanced statement blocked (`422`), binary `.txt` spoof rejected (`400`), `DELETE /api/v1/statements/{id}` cleanup (`204`), and `tesseract 4.1.1` present in backend container -> **PASS**.

## 4. Real Headless Browser (Chromium / Firefox) Pixel & Layout Testing
- **Environment Check**: Host lacks Chrome/Chromium, `firefox` snap, and Playwright/Selenium browser binaries.
- **Status**: **NOT TESTED** in a real browser engine (UI logic & DOM interactions tested via `jsdom` + `vitest` and API proxy tested live via `:3000`).
