# 15. Encrypted Bank PDF Statement Password Vault Test Report

**Date:** 2026-12-13  
**Suite:** `BankPdfPasswordVaultAndSecurityTest`, `GmailCoordinatorAndAttachmentIntegrationTest`, `frontend/tests/vault_gmail.test.tsx`

---

## 1. Cryptographic & Functional Verification Results

| Test Case | Verification Detail | Status |
|---|---|---|
| **Dedicated `APP_DOCUMENT_PASSWORD_KEY` Domain Separation** | `DocumentPasswordCryptoService` uses `pwd:v<n>` + SHA-256 domain tag strictly isolated from `TokenCryptoService` (`enc:v1`). Verified `TokenCryptoService` cannot decrypt `pwd:v1` secret into plaintext. | **PASS** |
| **Random IV per Encryption** | Encrypting identical password `"RAHU1234"` twice yields distinct ciphertexts. | **PASS** |
| **Fail-Closed Key Absence** | `DocumentPasswordCryptoService("", 1, "")` returns `isConfigured() == false` and throws `IllegalStateException` before writing plaintext. | **PASS** |
| **Zero-Downtime Key Rotation (`v1 -> v2`)** | `v2` instance configured with `previous-keys="1:<v1Key>"` decrypts `v1` envelope and re-encrypts to `pwd:v2:`. | **PASS** |
| **Real Encrypted PDF End-to-End Gmail Attachment Unlock** | PDFBox 128-bit protected statement encrypted with `"CUST1234"` downloaded from fake Gmail transport, unlocked in-memory via saved vault rule, parsed via coordinate PDF engine, committed, and cross-source deduplicated against email alert (`1` canonical txn + evidence rows). | **PASS** |
| **Wrong Password Rejection & UI Secret Masking** | `BankPdfPasswordConfig.toString()` omits `encryptedSecret`; `BankPasswordsCard` unit test asserts `"•••• (8 chars)"` displayed and plaintext never rendered in DOM. | **PASS** |
| **16 Indian Bank Templates Research Coverage** | `templateCatalog()` exposes documented HDFC/ICICI/SBI/Axis/Kotak/IDFC FIRST/IndusInd/Yes/Federal rules alongside Manual & Email-Hint modes. Real proprietary bank PDFs vary per bank revision and require user confirmation. | **PARTIAL** |
