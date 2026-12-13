# 09. Automated Test Report

All verification commands ran after the final code changes with zero skipped or relaxed assertions.

## Backend Suite (`./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`)
- **Result**: `BUILD SUCCESSFUL in 1m 6s` — **72 tests run, 0 failed, 0 skipped** across **23 test suites**, plus `:jacocoTestReport`, `:checkstyleMain` (max 300 lines/file, no unused/star imports), and `:checkstyleTest`.
- **New / Updated Ingestion Test Suites**:
  - `DateAmountNormalizationTest` (3/3 pass): multi-format dates, leap years, Dec-Jan rollover, day-first voting, OCR date/digit fixes, INR/USD/EUR amount parsing, CC payment & failed-UPI semantics, CSV formula/HTML sanitization.
  - `StructuredParsersTest` (4/4 pass): magic-byte spoofing override, path traversal cleanup, CSV BOM/semicolon/preamble/`Description`-`cr` collision fix, POI `.xls`/`.xlsx`, `OFX`, `MT940`, `CAMT.053` + XXE block.
  - `PdfCoordinateAndOcrParserTest` (2/2 pass): multi-page PDF with shifted headers, missing continuation headers, credit-before-debit columns, wrapped narrations, footer filtering, scanned image PDF OCR routing (`OcrEngine` mock & missing-binary warning), encrypted PDF `422` errors.
  - `StatementAccuracyAndPerfTest` (2/2 pass): ground-truth ICICI CSV reconciliation & 5,000-row benchmark.
  - `ReconciliationAndWorkflowE2eTest` (2/2 pass): full Spring Boot MockMvc multipart upload -> edit -> confirm -> overlapping file dedup -> Hybrid RAG search -> unbalanced `FAILED` gate -> CC statement due update.
  - Legacy regression `StatementAndSmsParserTest` (4/4 pass) & all existing platform/JPA/service suites (55/55 pass).

## Frontend Suite (`cd frontend && npm run lint && npm test && npm run build`)
- `npm run lint`: **PASS** (0 errors)
- `npm test` (`vitest run`): **15/15 PASS** (including new `statements.ts` upload/metadata/row-edit/confirm/delete contract tests)
- `npm run build` (`tsc -b && vite build`): **PASS** (`built in 1.14s`)
