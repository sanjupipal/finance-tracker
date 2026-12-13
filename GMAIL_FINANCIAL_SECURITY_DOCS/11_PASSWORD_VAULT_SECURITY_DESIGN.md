# 11. Encrypted Bank PDF Statement Password Vault Design

**Date:** 2026-12-13

---

## 1. Key Separation & Cryptography (`DocumentPasswordCryptoService`)

- **Dedicated Environment Variable:** `APP_DOCUMENT_PASSWORD_KEY` (bound via `app.document-password.key`).
- **Domain Separation:** Strictly independent of `APP_TOKEN_ENCRYPTION_KEY`. Uses HKDF-like SHA-256 domain key derivation (`"finance-tracker-pdf-password-vault-v1"` + key material) when deriving the 256-bit AES key from operator key material, supporting configurable legacy/rotated key version ring (`app.document-password.previous-keys`) for zero-downtime key rotation.
- **Ciphertext Envelope:** `pwd:v<keyVersion>:<base64(12-byte SecureRandom IV)>:<base64(AES-GCM ciphertext + 128-bit auth tag)>` using `AES/GCM/NoPadding`.
- **Fail-Closed Policy:** Adding/updating/decrypting vault passwords throws a controlled, non-secret `IllegalStateException` if `APP_DOCUMENT_PASSWORD_KEY` is unconfigured — never storing plaintext passwords in SQLite.

## 2. Password Modes & User Transparency

Each `bank_pdf_password_configs` entry supports:
1. **`MANUAL`**: Exact user-entered password stored encrypted at rest.
2. **`DOCUMENTED_TEMPLATE`**: Pre-labeled documented pattern (e.g. HDFC CustID, Axis Name4 UPPER + DDMM, Kotak CRN, IDFC DOB DDMMYYYY, Yes CIF + DDMMYYYY) where the user explicitly supplies/confirms their encrypted credential value.
3. **`EMAIL_HINT`**: Matches the bank's stated password hint inside the statement email to pick among configured bank/card entries safely without guessing arbitrarily.

## 3. Brute-Force / Lockout & Zero-Leakage Rules

- Plaintext passwords never appear in logs, exception stack traces, JSON responses, `ExportService` backups, or React state after save.
- `BankPdfPasswordService` tracks `failed_attempts` and `locked_until` (`max_attempts = 5` default); after exceeding max failures, automated PDF decryption pauses safely with `PASSWORD_FAILED` status until the user updates/unlocks the configuration in Settings.
- Decryption occurs strictly in memory inside PDFBox (`Loader.loadPDF(bytes, password)`) and never writes unlocked temp files to disk.
