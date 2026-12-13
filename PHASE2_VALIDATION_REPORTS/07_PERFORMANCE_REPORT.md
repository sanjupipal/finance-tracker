# 07. Performance & Resource Consumption Report

## Measured Automated Benchmarks (`StatementAccuracyAndPerfTest` & `RagAnalyticsAndPerfValidationTest`)
- **20,000-row Excel Workbook (`.xlsx`, Apache POI)**: parsed & normalized in **`4,076 ms`** (`4.08 s`, threshold `< 15,000 ms`) — **PASS**.
- **250-page Multi-Page Digital PDF (PDFBox `3.0.3` coordinate extractor)**: parsed all 250 pages & 250 transactions in **`236 ms`** (threshold `< 15,000 ms`) — **PASS**.
- **5,000-row CSV**: parsed under `5,000 ms` threshold inside `StatementAccuracyAndPerfTest` — **PASS**.
- **OCR Timeout & Heavy Stderr Recovery (`TesseractOcrEngine`)**:
  - *Baseline before fix*: Hung indefinitely (**> 11 minutes**, cancelled manually) on 100 KB stderr + sleeping OCR subprocess.
  - *After fix*: Drains stdout/stderr asynchronously and enforces 30s `waitFor` timeout + `destroyForcibly()`, completing safely cleanly within budget — **PASS**.

## Live Docker Deployment Metrics (`docker stats --no-stream`)
- `finance-tracker-backend`: **`0.31%` CPU**, **`418.2 MiB` / `14.84 GiB` RAM (`2.75%`)** — **PASS**.
- `finance-tracker-frontend` (Nginx `alpine`): **`3.68%` CPU**, **`16.59 MiB` / `14.84 GiB` RAM (`0.11%`)** — **PASS**.
- **15 MB Binary PDF Stress**: Boundary limits (`max-file-bytes: 15728640`, Nginx `client_max_body_size 20M`, `max-pages: 250`, `max-rows: 20000`) configured cleanly; full 15 MB binary PDF stress upload via HTTP **NOT TESTED** explicitly (250-page & 20k-row memory bounds tested in-JVM).
