# 02. Financial Classification & Multi-Amount Disambiguation Audit

**Date:** 2026-12-13  
**Scope:** `SmsPatterns.java`, `RuleEngine.java`, `RawMessageProcessor.java`, `EmailAlertAndBillParser.java`, `Transaction.java`, `TransactionIngestionWriter.java`

---

## 1. Root Causes of Income vs Expense & Email Misclassification

### Defect 1: First-Match Regex Grabbing Balances & Limits (`SmsPatterns.java:103-104`)
`RuleEngine.parse(...)` delegates directly to `SmsPatterns.extractAmount(text)`, which takes the **first** numeric match of `Rs/INR/₹`.
- If an email body or HTML header states:
  `"Available Balance: ₹45,000 | Daily Limit: ₹1,00,000 | Transaction Amount: ₹5,000"`,
  `extractAmount` extracts **₹45,000** as the transaction amount!
- Similarly, statement summary emails containing `"Statement Total: ₹30,000, Minimum Due: ₹2,000, Payment Received: ₹5,000, Remaining Due: ₹25,000"` either grab `₹30,000` (wrongly creating a ₹30,000 expense) or confuse bill summaries with cash movement.

### Defect 2: Conflated `type` vs Financial Direction (`Transaction.java:32-36`, `SmsPatterns.java`)
`Transaction` only has a single `type` string (`INCOME`, `EXPENSE`, `TRANSFER`, `INVESTMENT`, `REFUND`). There is **no separate `flow_direction`** (`INFLOW`, `OUTFLOW`, `UNKNOWN`) and **no rich `economic_class`** (`INCOME`, `EXPENSE`, `INTERNAL_TRANSFER`, `EXTERNAL_TRANSFER`, `CREDIT_CARD_PAYMENT`, `REFUND`, `REVERSAL`, `BANK_CHARGE`, `INTEREST_RECEIVED`, `INTEREST_PAID`, `INVESTMENT`, `LOAN_PRINCIPAL`, `LOAN_INTEREST`, `CASH_WITHDRAWAL`, `CASH_DEPOSIT`, `CASHBACK`, `TAX`, `UNKNOWN`).
Consequently:
- Credit card bill payments in bank debit alerts (`"debited Rs 15,000 towards HDFC Credit Card"`) risk being classified as `EXPENSE` unless specifically caught by a limited keyword check, double-counting expenses already imported via card statements.
- Refunds (`"Refund of ₹2,000 credited"`) are sometimes treated as `INCOME` instead of `REFUND` (contra-expense), overstating household monthly income.
- Bank charges / GST / Loan EMI interest vs principal / ATM cash withdrawals (cash transfer vs spend) / Reversals / Cashback lack canonical distinction.
- Balance-only alerts (`"Available balance is ₹47,500"`), failed/declined transaction notices, OTPs, and marketing promos lack an explicit 28-type email classifier — `EmailAlertAndBillParser.isFinancialEmail(...)` returns `true` for ANY email containing `"payment"`, `"statement"`, or **any rupee amount** (`SmsPatterns.extractAmount(cleanBody) != null`, line 56)! Even promotional credit card loan offers (`"Get pre-approved loan of ₹5,00,000!"`) pass `isFinancialEmail`!

### Defect 3: Text-Only Pipeline Without Email Context (`RawMessageProcessor.java:80-134`)
- `MailboxService.sync()` sends raw concatenated string `"Subject: ...\nFrom: ...\nBody"` into `RawMessageProcessor`.
- Sender domain (`@hdfcbank.net`, `@icicibank.com`, `@sbi.co.in`, etc.) is not verified against known issuer patterns.
- No candidate amount context spans or extraction evidence are persisted, so users in the Review Queue cannot inspect *why* an email produced `₹5,000` or correct its classification rules safely.

---

## 2. Target Canonical Classification Model

1. **Email Notification Taxonomy (28 classes)** distinguishing genuine settled transactions (`DEBIT_ALERT`, `CREDIT_ALERT`, `UPI_ALERT`, `IMPS_ALERT`, `NEFT_ALERT`, `RTGS_ALERT`, `ATM_WITHDRAWAL`, `DEBIT_CARD_PURCHASE`, `CREDIT_CARD_PURCHASE`, `CREDIT_CARD_PAYMENT`, `SALARY_CREDIT`, `INTEREST_CREDIT`, `REFUND_NOTIFICATION`, `REVERSAL_NOTIFICATION`, `EMI_DEBIT`, `LOAN_REPAYMENT`, `INVESTMENT_CONFIRMATION`, `INSURANCE_PREMIUM`, `BANK_FEE`, `CASHBACK`, `FOREX_ALERT`) vs non-ledger informational emails (`CREDIT_CARD_STATEMENT`, `BANK_STATEMENT`, `TRANSACTION_SUMMARY`) vs strict non-transactions (`FAILED_TRANSACTION`, `MARKETING_OFFER`, `OTP_SECURITY`, `NON_FINANCIAL`).
2. **Multi-Amount Candidate Extractor**: Tokenizes ALL monetary spans in an email with surrounding ±45-char context, labels semantic roles (`TRANSACTION_AMOUNT`, `AVAILABLE_BALANCE`, `LIMIT`, `TOTAL_DUE`, `MIN_DUE`, `OUTSTANDING`, `REWARD_POINTS`, `UNKNOWN`), rejects reference/account numbers and balances/limits, and stores the matched evidence snippet.
3. **Separated Axes on `Transaction`**:
   - `flow_direction`: `INFLOW | OUTFLOW | UNKNOWN`
   - `economic_class`: 18 canonical economic categories above, backwards-compatible with existing `type` (`INCOME | EXPENSE | TRANSFER | INVESTMENT | REFUND`) so `FinanceEngine` / budgets / dashboards never double-count transfers/CC payments or misclassify refunds/cashback!
4. **Multi-Factor Confidence Gating**: Separate scores for sender, notification type, amount evidence, direction, economic class, merchant, and account -> `HIGH` (auto-confirm if valid), `MEDIUM` (`NEEDS_REVIEW`), `LOW` (held in `email_messages` / review without polluting ledger totals).
