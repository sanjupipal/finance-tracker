# 08. Canonical Financial Transaction Data Model

**Date:** 2026-12-13  
**Migration:** `V19__gmail_intelligence_password_vault_security.sql`

---

## 1. Separation of Financial Direction and Economic Classification

Every financial record ingested via Gmail emails, Gmail attachments, manual bank/card statements, SMS/paste imports, or manual entry is normalized into two independent axes alongside legacy `transactions.type` for 100% backwards compatibility with existing budgets, insights, and UI filters:

1. **`flow_direction`**: Physical movement of money or card credit impact.
   - `INFLOW` (credit into bank/wallet, refund/cashback/reversal returned, salary/interest credited)
   - `OUTFLOW` (debit from bank/wallet, credit card purchase expenditure, ATM cash withdrawal, investment contribution)
   - `UNKNOWN` (indeterminate or needs manual review)

2. **`economic_class`**: Accounting / household economics meaning.
   - `INCOME` (salary, bonus, freelance payout, dividend, rental income)
   - `EXPENSE` (merchant purchases, dining, utilities, groceries, travel, card purchases)
   - `CREDIT_CARD_PAYMENT` (bank transfer paying a credit card bill — settlement, **not** double-counted as expense)
   - `INTERNAL_TRANSFER` (own-account transfer, sweep-in/out)
   - `EXTERNAL_TRANSFER` (peer-to-peer / family transfer where not merchant spend)
   - `REFUND` (merchant refund crediting back an earlier expense; auto-linked via `linked_transaction_id`)
   - `REVERSAL` (failed-txn reversal / chargeback credit)
   - `BANK_CHARGE` (SMS fee, late fee, forex markup, minimum balance charge)
   - `TAX` (GST / TDS / STT)
   - `INTEREST_RECEIVED` (savings/FD interest credit)
   - `INTEREST_PAID` (loan/overdraft/card finance charge)
   - `INVESTMENT` (SIP, mutual fund, stocks, PPF, NPS, FD purchase)
   - `LOAN_PRINCIPAL` (EMI principal repayment)
   - `LOAN_INTEREST` (EMI interest component)
   - `CASH_WITHDRAWAL` (ATM cash withdrawal — liquidity shift)
   - `CASH_DEPOSIT` (ATM/branch cash deposit)
   - `CASHBACK` (promotional/reward cashback credit)
   - `UNKNOWN`

---

## 2. Provenance & Traceability Fields

`transactions` retains:
- `amount DECIMAL(15,2)` (canonical non-negative magnitude), `debit_amount DECIMAL(15,2)`, `credit_amount DECIMAL(15,2)`, `currency`
- `flow_direction`, `economic_class`, backwards-compatible `type` (`INCOME | EXPENSE | TRANSFER | INVESTMENT | REFUND`)
- `tx_date`, `posting_date`, `value_date`
- `reference_id`, `tx_hash`
- `gmail_message_id`, `gmail_thread_id`, `attachment_id`
- `source_document_id`, `raw_message_id`, `import_batch_id`, `linked_transaction_id`
- `original_extraction_value`, `parser_version`, `classification_version`, `source_evidence_json`

Multi-source convergence is recorded in **`source_transaction_evidence`** so when a Gmail alert, a bank PDF attachment, and a manual CSV export all report the same transaction, **one canonical transaction** exists in `transactions` backed by up to 3 auditable provenance links.
