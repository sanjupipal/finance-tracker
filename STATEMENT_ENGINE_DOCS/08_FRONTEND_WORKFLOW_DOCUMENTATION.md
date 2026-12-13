# 08. Frontend Workflow Documentation

## 7-Step React Import Wizard (`StatementWizard.tsx` + `StatementWizardParts.tsx`)

Integrated into the **Transactions -> Import & Sources** view (`SourcesPanel.tsx`), calling typed endpoints in [statements.ts](file:///home/sanju/Desktop/Fnc-app/frontend/src/services/api/statements.ts) via `http/client.ts`.

1. **Upload**: Multi-file drag-and-drop zone and file picker accepting `.pdf,.csv,.tsv,.xls,.xlsx,.ofx,.qfx,.mt940,.sta,.xml,.txt,.eml`, optional Bank/Type hints, OCR fallback toggle, opt-in local AI rescue toggle, and in-memory PDF password prompt that clears password inputs on cancel/error.
2. **Detection**: Displays detected bank/issuer, format badge, `BANK`/`CREDIT_CARD` classification, masked account last-4 digits, statement period, currency, and page count, with live override dropdowns (`PATCH /api/v1/statements/{id}`).
3. **Extraction Summary**: Displays total rows, Ready/Needs Review/Invalid counts, duplicate counts, excluded counts, and computed `BigDecimal` debit/credit totals across queued files.
4. **Interactive Preview & Editing**: Filter pills (`All`, `Debits`, `Credits`, `Duplicates`, `Needs Review`, `Invalid`), search box, responsive desktop table & mobile cards, inline editing for date, merchant, category, and include/exclude checkboxes (`PATCH /api/v1/statements/{id}/rows/{rowId}`).
5. **Financial Reconciliation**: Displays balance checks, credit card liability arithmetic (`Prev + Charges - Credits = Total Due`), running balance continuity breaks, warnings, and explicit mismatch acknowledgment requirement when status is `FAILED`.
6. **Confirmation**: Lets users opt into updating linked bank account balance or credit card statement/min due, discard the staged batch, or confirm commit (`POST /api/v1/statements/{id}/confirm`).
7. **Completion**: Renders final imported/review/duplicate receipt with direct navigation to View Transactions (`/transactions?tab=ledger`), Review Flagged Items (`/transactions?tab=review`), Accounts & Cards (`/wealth`), Financial Insights (`/insights`), and Ask AI (`useAssistant().openAssistantWithPrompt`).
