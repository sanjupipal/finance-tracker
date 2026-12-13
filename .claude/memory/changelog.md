# Project Memory Changelog

Records meaningful updates to `.claude/MEMORY.md` and `.claude/memory/*.md`.

---

## 2026-12-11 — Axio-Inspired Ledger, Automated Ingestion & Hybrid RAG Implementation
- **Reason:** Completed multi-agent discovery/debate (`DEC-006`–`DEC-010`) and full-stack implementation across schema `V12`–`V15`, accounting engine, automated ingestion, Hybrid RAG assistant, React SPA, security hardening, and independent code/security reviews.
- **Verified facts captured:**
  - Flyway migrations expanded to `V1`–`V15` (liquid account balances, `bills`, `transaction_splits`, `tags`, `duplicate_candidates`, `ingestion_cursors`, `document_chunks` + SQLite FTS5 `document_chunks_fts`).
  - Added PDF (`pdfbox:3.0.3`), CSV (`commons-csv:1.12.0`), multi-format Indian SMS parsing, AES-256-GCM token encryption (`TokenCryptoService`), opt-in API token auth (`ApiTokenAuthFilter`), and Hybrid RAG (`QueryIntentRouter`, `HybridDocumentRetriever`, `NumericGroundingVerifier`).
  - Resolved `ISS-001` through `ISS-004`; added `ISS-007` (Docker daemon & live external credential limits).
  - Verified **57/57** backend tests across 17 suites (`0` failures/skipped), `:checkstyleMain`, `:checkstyleTest`, `:jacocoTestReport`, **11/11** frontend Vitest tests, `npm run lint`, `npm run build`, and `docker compose config --quiet`.

---

## 2026-12-11 — Initial Persistent Memory & Governance Restructuring
- **Reason:** Complete audit and restructuring of `.claude/` into a governed multi-agent engineering organization with persistent cross-session memory.
- **Verified facts captured:**
  - Confirmed Java 17, Spring Boot 3.4.4, Gradle 8.14.5, React 19.3.0, Vite 8.3.2, Capacitor 8.5.3, Flyway `V1`–`V11`.
  - Corrected stale docs: Spring AI / Ollama removed in favor of OpenRouter (`openrouter`) + OpenCode (`opencode`) + `none`; `DashboardServiceTest` now passes (45/45 backend tests PASS, 9/9 frontend Vitest PASS, `npm run lint` PASS, `npm run build` PASS, `docker compose config` PASS).
  - Logged open technical/security findings (`ISS-001` through `ISS-006`) and formalized `DEC-001` through `DEC-005`.
- **Governance changes:**
  - Moved governance docs to `.claude/governance/` and templates to `.claude/templates/`.
  - Standardized 14 agents (merged & retired `developer.md` overlap) and updated all 8 skills.
