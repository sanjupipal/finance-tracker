# 08. Security Review

| Control / Vector | Audit Finding & Action | Live / Automated Verification | Status |
|---|---|---|---|
| **Compose Credential Leak & Interpolation** | `docker-compose.yml` previously contained literal OAuth client ID/secret defaults inside invalid `${VAR:...}` syntax (blocking `docker compose up`). Replaced with `${GOOGLE_CLIENT_ID:-}` and `${GOOGLE_CLIENT_SECRET:-}`. | `docker compose up -d --build` verified cleanly | **PASS** |
| **Extension Spoofing & Traversal** | `FileValidationService` checks magic bytes before filename extension (`../../etc/hdfc_spoof.csv` sanitized to `hdfc_spoof.csv`, detected `PDF_DIGITAL`). | Verified in `StructuredParsersTest` | **PASS** |
| **Binary `.txt` Bypass on `/import/upload`** | Legacy `.txt`/`.eml` path bypassed validation. Added NUL-byte binary payload rejection -> HTTP `400`. | Verified live against `:3000/api/v1/import/upload` (`HTTP 400`) | **PASS** |
| **XML External Entity (XXE)** | `Camt053StatementParser` disables DOCTYPE, external general/parameter entities, external DTD/schemas -> throws `IllegalArgumentException` (`400`). | Verified in `StructuredParsersTest` | **PASS** |
| **ZIP-Bomb OOXML Protection** | `FileValidationService` sets `ZipSecureFile.setMinInflateRatio(0.01d)` and `maxEntrySize=50MB` plus pre-scan entry/traversal check. | Verified in `FileValidationService` | **PASS** |
| **CSV Formula Injection & XSS** | `TransactionSemanticsClassifier.sanitizeField` strips HTML/`<script>` and prefixes `'`, updated to also neutralize leading `-`, and wired into `StatementImportService.updateRow`. | Verified in `DateAmountNormalizationTest` | **PASS** |
| **PII Redaction & Password Handling** | PDF/Excel passwords kept in memory only (`StatementWizard` clears password state); `maskSensitiveText` redacts 9-18 digit numbers & PAN after bank/last4 detection; temp PNGs deleted in `finally`. | Inspected & tested (`PdfCoordinateAndOcrParserTest`) | **PASS** |
| **Auth Enforcement (`app.auth.mode`)** | Default `APP_AUTH_MODE=none` per single-user/household dev architecture (`APP_AUTH_MODE=token` opt-in). Multi-tenant user isolation N/A without multi-user accounts. | Architectural baseline documented | **PARTIAL / OPT-IN** |
