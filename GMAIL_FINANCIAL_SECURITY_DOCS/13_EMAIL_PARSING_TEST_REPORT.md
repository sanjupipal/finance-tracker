# 13. Financial Email Parsing & Disambiguation Test Report

**Date:** 2026-12-13  
**Suite:** `FinancialEmailIntelligenceTest`, `GmailCoordinatorAndAttachmentIntegrationTest`

---

## 1. Verified Scenarios & Observed Outcomes

| Scenario | Input Pattern Tested | Observed Result | Status |
|---|---|---|---|
| **Multi-Amount Trap (Balance First)** | `"Available Balance: Rs. 45,000.00 \| Daily Limit: Rs. 1,00,000.00 \| Transaction amount: ₹5,000.00 debited ..."` | Extracted **5000.00**, `OUTFLOW`, `EXPENSE`, `HIGH` confidence (`verifiedSender=true`) | **PASS** |
| **Credit Card Statement Trap** | `"Statement Total: ₹30,000.00, Minimum Due: ₹2,000.00, Remaining Due: ₹25,000.00"` | Classified `CREDIT_CARD_STATEMENT`, `ledgerEligible=false`, `IGNORED` (zero bogus expense) | **PASS** |
| **CC Purchase vs CC Bill Settlement** | Purchase (`₹8,999.00 at Amazon`) vs Payment (`₹15,000.00 received`) | Purchase -> `CREDIT_CARD_PURCHASE / OUTFLOW / EXPENSE`; Payment -> `CREDIT_CARD_PAYMENT` | **PASS** |
| **Salary Credit** | `"credited with Rs. 75,000.00 towards salary"` | `INFLOW`, `INCOME`, **75000.00** | **PASS** |
| **Interest Credit** | `"Savings interest credited Rs. 640.50"` | `INFLOW`, `INTEREST_RECEIVED`, **640.50** | **PASS** |
| **Refund Credit** | `"Refund of ₹2,000.00 has been credited back"` | `INFLOW`, `REFUND`, **2000.00** | **PASS** |
| **Loan EMI Debit** | `"EMI debited Rs. 12,500.00 ... Home Loan"` | `OUTFLOW`, `LOAN_PRINCIPAL`, **12500.00** | **PASS** |
| **Bank / Card Annual Fee** | `"Annual fee debited INR 590.00 from your credit card"` | `BANK_FEE`, `OUTFLOW`, `BANK_CHARGE`, **590.00** | **PASS** |
| **Hard Non-Transaction Rejections** | OTP code (`849201`), Failed UPI (`₹1,250.00`), Promotional loan offer (`₹5,00,000`), Balance enquiry (`₹47,500`) | All 4 classified `OTP_SECURITY` / `FAILED_TRANSACTION` / `MARKETING_EMAIL` / `TRANSACTION_SUMMARY` with `ledgerEligible=false` | **PASS** |
| **HTML Table Extraction + Plain Boilerplate** | Multipart email containing generic `text/plain` + tabular `text/html` `<td>INR 4,250.00 debited at Swiggy</td>` | Extracted `4,250.00 debited at Swiggy` cleanly alongside PDF attachment reference | **PASS** |
| **Live Real Gmail Mailbox Corpus** | Real-world live OAuth mailbox against Google servers | Offline sandbox environment without user Gmail credentials | **NOT TESTED** |
