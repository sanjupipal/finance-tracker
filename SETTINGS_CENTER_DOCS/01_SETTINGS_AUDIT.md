# 01. Existing Settings Audit Report

**Date:** 2026-12-13  
**Scope:** Backend (`ApiController`, `WealthApiController`, `ReferenceService`, `AutoReferenceService`, `ExportService`, `BankPdfPasswordController`, `MailboxController`), Schema (`V1`–`V19`), Frontend (`SettingsPage.tsx`, `BankPasswordsCard.tsx`, `tokens.css`, `format.ts`).

---

## 1. Executive Summary

The existing Settings implementation covers 4 isolated panels stacked on a single scrolling page (`SettingsPage.tsx`): Household Members (`name`, `monthlyIncome`), Merchant Auto-Categorization Rules (`pattern`, `merchantName`, `categoryId`), Connected Banks · Statement Passwords (`BankPasswordsCard`), and raw JSON Backup/Restore (`ExportService`).

There is currently **zero persistence** for user profile/regional/currency/date preferences, notification thresholds, transaction automation toggles, budget preferences, AI/RAG configuration, security privacy retention, or appearance settings — and existing controllers mix settings endpoints across `ApiController`, `WealthApiController`, `BankPdfPasswordController`, and `MailboxController` with no unified overview, status indicators, or search.

---

## 2. Verified Problems & Risks

| # | Area | Severity | Verified Observation |
|---|---|---|---|
| 1 | **Household Members** | **HIGH** | `Person` only tracks `name`, `monthly_income`, `currency`, `active`. Missing relationship, income type/frequency, primary/contribution flag, notes, archive/restore endpoints, dependency check on removal, and data-quality warnings for suspicious incomes (e.g. `₹12/month`). |
| 2 | **Merchant Rules Engine** | **CRITICAL** | `MerchantRule` has `match_type` column defaulted to `CONTAINS` in DB, **never read** by `AutoReferenceService.resolveCategory()` (hardcoded `.contains()` in first-iteration order!). Missing priority, direction/economic class, account/card/source scope, active toggle, safe regex matching, testing/impact preview tool, quality audit (to catch noisy email-fragment patterns), revision history/rollback, and historical backfill preview. |
| 3 | **Hardcoded Preferences** | **HIGH** | `frontend/src/utils/format.ts` hardcodes `₹` and `en-IN`; `tokens.css` defines `[data-theme="dark"]` with no persisted preference or UI toggle; `PeriodRange`/date defaults are hardcoded per component. |
| 4 | **Transaction / Budget / AI / RAG / Statement / Notification Settings** | **HIGH** | Parameters like OCR fallback toggle, reconciliation tolerance, RAG chunk limit, AI consent/local-only mode, duplicate handling, transfer exclusion, budget warning thresholds (`50%/75%/90%/100%`), and notification preferences have no persistent DB table or runtime wiring. |
| 5 | **Backup & Restore** | **HIGH** | `ExportService.exportAllMap()` emits raw tables without a versioned manifest (backup ID, timestamp, schema version, checksum, module record counts) or selective export/dry-run validation preview before restore. |
| 6 | **Security & Diagnostics** | **MEDIUM** | No unified endpoint reporting live secret configuration health (`APP_TOKEN_ENCRYPTION_KEY`, `APP_DOCUMENT_PASSWORD_KEY`, auth mode), retention policies, Flyway schema status, OCR binary readiness, RAG index health, or sanitized diagnostic report export. |
