# 11. Performance and Memory Report

## Measured & Configured Bounds
- **Large CSV Benchmark (`StatementAccuracyAndPerfTest.parsesLargeFiveThousandTransactionStatementWithinMemoryAndTimeBounds`)**:
  - Parsed `5,000` normalized transactions via `CsvParserAdapter` + `TabularStatementMapper` well within the `5000 ms` threshold (completed inside full Gradle test run; individual unit suite finished in sub-second time).
- **Configured Ingestion Guardrails (`application.yml` & `nginx.conf`)**:
  - Spring multipart caps: `max-file-size: 15MB`, `max-request-size: 30MB`.
  - Nginx proxy upload limit (`frontend/nginx.conf`): `client_max_body_size 20M`.
  - Application statement guardrails (`app.statement.*`):
    - `max-file-bytes: 15728640` (`15 MB`)
    - `max-pages: 250` (`PdfCoordinateExtractor`)
    - `max-rows: 20000` (`TabularStatementMapper` / `TextStatementParser`)
    - `ZipSecureFile`: `minInflateRatio = 0.01`, `maxEntrySize = 50 MB` (`FileValidationService`).
- **OCR Resource Isolation**: `PDFRenderer` renders **only** pages flagged with `< 15` selectable alphanumeric characters (never rasterizing digital PDF pages unnecessarily), applies a grayscale contrast stretch, invokes `tesseract` with a 30s timeout, and deletes temporary `.png` files in a `finally` block.
- **SQLite Contention Handling**: Staging rows commit inside a single `@Transactional` boundary (`StatementCommitService`), avoiding per-row standalone auto-commit bursts.
