# 07. Backend API Documentation

All endpoints under `/api/v1/statements` are wrapped in the standard `ApiResponse` JSON envelope (`success`, `message`, `data`, `error`, `errorCode`, `timestamp`) via `ApiResponseAdvice` & `GlobalExceptionHandler`.

| Method | Path | Purpose & Key Payloads / Error Codes |
|---|---|---|
| `POST` | `/api/v1/statements/upload` | Multipart upload (`file`, optional `password`, `bankHint`, `kindHint`, `accountId`, `allowOcr=true`, `allowAiFallback=false`). Validates magic bytes, parses & stages rows, classifies duplicates, reconciles balances. Returns HTTP `201` with `StatementDetailDto`. Returns HTTP `422` (`PDF_PASSWORD_REQUIRED` / `INVALID_PDF_PASSWORD`) on locked PDFs. |
| `GET` | `/api/v1/statements` | Lists recent staged/imported statements (`StatementSummaryDto[]`). |
| `GET` | `/api/v1/statements/{id}` | Returns full metadata, validation report, and staged rows (`StatementDetailDto`). |
| `PATCH` | `/api/v1/statements/{id}` | Updates `detectedBank`, `statementCategory`, `accountHint`, `currency`, `targetAccountId`, `targetPersonId`; re-runs duplicate matching and reconciliation live. |
| `PATCH` | `/api/v1/statements/{id}/rows/{rowId}` | Edits `txDate`, `description`, `merchant`, `amount`, `direction`, `txType`, `categoryId`, `included` and recomputes reconciliation live. |
| `POST` | `/api/v1/statements/{id}/confirm` | Body `ConfirmStatementRequest`: `targetAccountId`, `targetPersonId`, `acknowledgeReconciliationMismatch`, `updateAccountBalance`, `updateCardDues`. Blocks `FAILED` reconciliation unless explicitly acknowledged. Atomically writes `transactions`, `import_batches`, `financial_source_documents`, FTS5 `document_chunks`, and optional card dues/account balance. |
| `DELETE` | `/api/v1/statements/{id}` | Discards a staged statement upload cleanly (`204 No Content`). |
| `POST` | `/api/v1/import/upload` | Legacy one-shot upload endpoint (`ApiController`) now backed by `StatementImportService` + includes `accountsCreated` & `rulesCreated`. |
