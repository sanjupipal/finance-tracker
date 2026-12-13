# 02. Existing Settings Inventory

**Date:** 2026-12-13

| Domain | Existing UI Location | Backend Endpoint / Service | Persistence | Real Runtime Effect |
|---|---|---|---|---|
| **Household Members** | `SettingsPage.tsx` | `GET /api/v1/settings/persons`, `POST /settings/person`, `PUT /settings/person/{id}` (`ReferenceService`) | `persons` (`V1`) | Drives dashboard expected household monthly income & owner dropdowns |
| **Merchant Rules** | `SettingsPage.tsx`, `ReviewPanel.tsx` | `GET /settings/rules`, `POST /settings/rule`, `PUT/DELETE /settings/rule/{id}` | `merchant_rules` (`V1`, `V14` added `match_type`) | `AutoReferenceService.resolveCategory` (`CONTAINS` only) during ingestion |
| **Bank PDF Password Vault** | `BankPasswordsCard.tsx` | `/api/v1/settings/bank-passwords/*` (`BankPdfPasswordController`) | `bank_pdf_password_configs` (`V19`) | Unlocks encrypted Gmail statement PDFs in-memory using `APP_DOCUMENT_PASSWORD_KEY` |
| **Backup & Restore** | `SettingsPage.tsx` | `GET /settings/export`, `POST /settings/import` (`ExportService`) | SQLite allowlist tables | Exports JSON (excluding tokens & vault) and imports validated `transactions` rows |
| **Gmail Integration** | `SourcesPanel.tsx` | `/api/v1/mailbox/*` (`MailboxController`, `MailboxService`, `GmailSyncCoordinator`) | `mailbox_connections`, `gmail_sync_jobs`, `email_*` | Full/incremental Gmail sync & attachment ingestion |
| **Accounts & Cards** | `WealthPage.tsx` | `/api/v1/settings/accounts`, `/api/v1/credit-cards/*` | `accounts`, `credit_cards` | Net worth, balances, billing cycles, card payment links |
| **Theme Tokens** | `frontend/src/styles/tokens.css` | None (no backend persistence or switcher UI) | None | Dark theme CSS vars unused at runtime |
