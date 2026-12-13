# 10. Accuracy and Reconciliation Report

## Deterministic Validation Rules (`StatementReconciliationService`)
- All monetary aggregations use `BigDecimal` with `RoundingMode.HALF_UP` (scale `2`).
- **Bank Reconciliation**: `Opening Balance + Computed Credits - Computed Debits == Closing Balance` within configurable tolerance (`app.statement.reconcile-tolerance=0.01`).
- **Credit Card Reconciliation**: `Previous Balance + Debits (Purchases/Fees/Interest) - Credits (Payments/Refunds/Cashback) == Total Amount Due`.
- **Running Balance Continuity**: Detects chronological `ASC`/`DESC` ordering automatically and checks every adjacent included row transition (`prevBal + signedDelta == currBal`).
- **Commit Guard**: Statements with `validationStatus = FAILED` cannot commit (`HTTP 422`) unless `acknowledgeReconciliationMismatch = true`.

## Observed Ground-Truth Fixture Metrics (`StatementAccuracyAndPerfTest` + `ReconciliationAndWorkflowE2eTest`)
- **ICICI Ground-Truth CSV Fixture** (INR `₹450.50` debit, `₹75,000.00` salary credit, `(2,000.00)` ATM withdrawal, `1,200.00` Amazon refund, `50,000.00` open -> `1,23,749.50` close):
  - Transaction extraction precision & recall: `4/4` (`100%`)
  - Date, amount, and direction match: `4/4` (`100%`)
  - Reconciliation status: `PASSED`, running balance breaks: `0`
- **HDFC Bank E2E Fixture** (including failed UPI attempt):
  - Auto-excluded `FAILED_ATTEMPT` row (`included = false`) while keeping closing balance `34500.00` reconciled (`PASSED_WITH_WARNINGS`).
  - Overlapping renamed re-upload: `EXACT_DUPLICATE` matched `2/2` settled transactions (`0` duplicate ledger writes).
- **Credit Card E2E Fixture** (`HDFC XXXX7712`):
  - Card autopay payment `10000.00 CR` typed `TRANSFER / CC_PAYMENT` (excluded from household expense metrics); purchase `3499.00 DR` imported; `CreditCard.statementBalance` updated to `3499.00` (`minDue = 500.00`).
