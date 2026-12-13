# 01. Existing Implementation Audit

## Pre-Rebuild Issues Identified Across Upload & Statement Flow

1. **UI / Backend Accept Mismatch**: `SourcesPanel.tsx` accepted `.json` while `ImportService.importUploadedFile` rejected `.json` and omitted `.xls`, `.xlsx`, `.ofx`, `.qfx`, `.mt940`, and `.camt053` XML formats.
2. **Missing Batch Response Counters**: `/api/v1/import/upload` omitted `accountsCreated` and `rulesCreated` fields returned by other import paths.
3. **Silent CSV Swallowing**: Legacy CSV parsing swallowed row/file errors and returned `0/0` without surfaced reconciliation warnings.
4. **Filename & Index Coupled Fingerprints**: `importStructuredCandidates` computed `txHash` using `source` (including filename) and global row index (`idx++`), breaking idempotency when overlapping monthly statements or renamed copies were re-uploaded.
5. **Dateless Rows Auto-Confirming**: `TransactionIngestionWriter` capped `SOURCE_FALLBACK` confidence at `0.85` against a `>= 0.85` auto-confirm threshold, allowing fallback `LocalDateTime.now()` dates to auto-confirm. Now capped at `0.80` (`NEEDS_REVIEW`).
6. **Hardcoded Account Type & Ignored Currency**: Legacy candidates lost source currency and did not consistently bind `last4` + `accountType` (`CREDIT_CARD` vs `BANK`).
7. **Single-Regex PDF Extractor**: Legacy `PdfStatementParser` relied on one rigid line regex (`dd/MM/yyyy ... amount`), failing on multi-page shifted headers, missing continuation headers, wrapped multi-line narrations, credit-before-debit column layouts, and image-only scans.
8. **Nginx 1 MB Body Cap**: `frontend/nginx.conf` lacked `client_max_body_size`, risking HTTP `413` on multi-page bank PDFs. Raised to `20M`.
9. **Password Retry State Retention & Raw Bare Upload Input**: Legacy modal retained failed passwords and gave no multi-step detection, editing, duplicate resolution, or reconciliation preview before database commit.
