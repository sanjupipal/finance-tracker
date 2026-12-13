# 06. Indian Banking Email & Notification Template Support Matrix

**Date:** 2026-12-13  
**Purpose:** Document observed Indian bank & credit card email notification patterns, debit/credit semantics, sender verification rules, and extraction strategy.

| Institution | Alert Channels Covered | Typical Verified Sender Domains | Debit Semantics (`OUTFLOW`) | Credit Semantics (`INFLOW`) | Multi-Amount / Non-Txn Traps | Support Level |
|---|---|---|---|---|---|---|
| **HDFC Bank** | Account Debit/Credit, UPI, IMPS/NEFT/RTGS, CC Spend, CC Bill | `@hdfcbank.net`, `@hdfcbank.com` | `debited from account`, `spent on HDFC Bank Card`, `paid towards` | `credited to account`, `received in account`, `refunded`, `NEFT Cr` | `Avl Bal`, `Available Credit Limit`, `Total Amount Due`, `Min Amount Due` | Supported (Rule + Profile) |
| **ICICI Bank** | Account Alert, iMobile UPI, Coral/Amazon Pay CC | `@icicibank.com` | `debited with`, `Transaction of INR ... on Credit Card` | `credited with`, `received by`, `Cashback/Refund credited` | `Available Balance`, `Available Credit Limit`, `Statement Total` | Supported (Rule + Profile) |
| **State Bank of India (SBI)** | YONO/OnlineSBI Alerts, SBI Card Alerts | `@sbi.co.in`, `@sbicard.com` | `debited by`, `spent on SBI Card`, `withdrawn at ATM` | `credited by`, `deposited`, `salary credited`, `interest credited` | `Avl Bal`, `Clear Bal`, `Credit Limit` | Supported (Rule + Profile) |
| **Axis Bank** | Account & UPI Alerts, Burgundy/Flipkart CC | `@axisbank.com` | `debited from A/c`, `spent on Axis Bank Credit Card` | `credited to A/c`, `received via UPI/IMPS` | `Avail. Bal`, `Remaining Credit Limit` | Supported (Rule + Profile) |
| **Kotak Mahindra Bank** | 811 / Savings / Kotak CC | `@kotak.com` | `debited with`, `used at` | `credited with`, `received in A/c` | `Updated Bal`, `Available Bal` | Supported (Rule + Profile) |
| **PNB / Bank of Baroda / Canara** | CBS SMS/Email Alerts & e-Statements | `@pnb.co.in`, `@bankofbaroda.co.in`, `@canarabank.com` | `debited from`, `DR` suffix | `credited to`, `CR` suffix, `Interest Cr` | `Clr Bal`, `Avl Bal` | Supported (Generic + Indian Markers) |
| **IDFC FIRST / IndusInd / Yes / Federal / Indian Bank** | Savings, FASTag/UPI & Credit Card Alerts | `@idfcfirstbank.com`, `@indusind.com`, `@yesbank.in`, `@federalbank.co.in`, `@indianbank.co.in` | `debited`, `spent`, `EMI deducted`, `NACH/ECS debit` | `credited`, `refund processed`, `cashback` | `Available Balance`, `Minimum Due`, `Total Due` | Supported (Generic + Issuer Matching) |

---

## Classification Rules Applied Across All Institutions

1. **Sender Weighting**: Verified domain (`*.hdfcbank.net`, `*.icicibank.com`, etc.) boosts sender confidence; unknown/promotional senders cannot bypass deterministic amount+verb guards.
2. **Negation / Non-Ledger Guards**:
   - Phrases containing `failed`, `declined`, `unsuccessful`, `timed out`, `rejected`, `could not be processed` -> classified `FAILED_TRANSACTION` -> **never** persisted as `CONFIRMED` financial transaction.
   - `OTP`, `one time password`, `MPIN`, `verification code`, `CVV` -> `OTP_SECURITY` -> **ignored**.
   - `pre-approved`, `apply now`, `exclusive offer`, `upgrade your card`, `win cashback upto` -> `MARKETING_OFFER` -> **ignored**.
   - Standalone `available balance is` or `credit card statement generated ... total due ... min due` without settled payment/charge action -> `CREDIT_CARD_STATEMENT` / `BANK_STATEMENT` / `TRANSACTION_SUMMARY` -> **no blind expense row created** (creates bill obligation hint or audit record only).
3. **Direction vs Economic Class Separation**:
   - Bank debit to Credit Card / Bill Desk Card Pay -> `OUTFLOW` + `CREDIT_CARD_PAYMENT` (or `TRANSFER`, never `EXPENSE`).
   - Refund / Cashback -> `INFLOW` + `REFUND` / `CASHBACK` (never `INCOME`).
   - Salary / Dividend / Bonus -> `INFLOW` + `INCOME`.
   - Interest credit -> `INFLOW` + `INTEREST_RECEIVED`.
   - Bank SMS alert charges / Annual fee / Late fee / GST on fee -> `OUTFLOW` + `BANK_CHARGE` / `TAX`.
   - SIP / Mutual Fund / PPF / NPS -> `OUTFLOW` + `INVESTMENT`.
   - Loan EMI -> `OUTFLOW` + `LOAN_PRINCIPAL` (or `LOAN_INTEREST` when explicitly interest).
   - ATM Withdrawal -> `OUTFLOW` + `CASH_WITHDRAWAL`.
