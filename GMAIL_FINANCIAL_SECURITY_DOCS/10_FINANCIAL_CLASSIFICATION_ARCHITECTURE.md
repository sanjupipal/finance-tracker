# 10. Financial Email Intelligence Engine Architecture

**Date:** 2026-12-13

---

## 1. Multi-Stage Deterministic Pipeline

1. **MIME & HTML Normalization (`MimeEmailExtractor`)**:
   - Traverses `multipart/*` recursively, collecting **both** `text/plain` and `text/html` (so plain-text boilerplates never shadow HTML transaction tables).
   - Converts `<table>`/`<tr>`/`<td>` into pipe/space-delimited readable lines, strips `<script>`, `<style>`, hidden CSS (`display:none`, `opacity:0`), comments, and invisible Unicode chars before inspection or RAG indexing.
2. **Sender Verification & Issuer Identification (`EmailSenderClassifier`)**:
   - Matches sender address/domain against known Indian banks, card issuers, UPI apps, brokerages, and payment gateways to emit `SenderVerificationResult (issuer, verifiedDomain, channelHint, senderConfidence)`.
3. **28-Type Notification Taxonomy (`EmailNotificationType`)**:
   - Classifies emails into settled alerts (`DEBIT_ALERT`, `CREDIT_ALERT`, `UPI_ALERT`, `IMPS_ALERT`, `NEFT_ALERT`, `RTGS_ALERT`, `ATM_WITHDRAWAL`, `DEBIT_CARD_PURCHASE`, `CREDIT_CARD_PURCHASE`, `CREDIT_CARD_PAYMENT`, `SALARY_CREDIT`, `INTEREST_CREDIT`, `REFUND_NOTIFICATION`, `REVERSAL_NOTIFICATION`, `EMI_DEBIT`, `LOAN_REPAYMENT`, `INVESTMENT_CONFIRMATION`, `INSURANCE_PREMIUM`, `BANK_FEE`, `CASHBACK`, `FOREX_ALERT`), informational statements (`CREDIT_CARD_STATEMENT`, `BANK_STATEMENT`, `TRANSACTION_SUMMARY`), or hard non-transactions (`FAILED_TRANSACTION`, `MARKETING_OFFER`, `OTP_SECURITY`, `NON_FINANCIAL`).
4. **Multi-Amount Semantic Disambiguation (`EmailAmountDisambiguator`)**:
   - Finds all currency amounts in the message along with ±55-char left/right semantic windows.
   - Scores each candidate based on proximity to **transaction triggers** (`debited`, `credited`, `spent`, `paid`, `charged`, `transaction amount`, `payment received`, `refunded`) vs **non-transaction traps** (`available balance`, `avl bal`, `clr bal`, `daily limit`, `credit limit`, `minimum due`, `total due`, `outstanding`, `remaining due`, `reward points`, masked account/card/UTR digits).
   - Selects the highest-scoring true transaction amount (never blindly taking regex match #1) and captures the exact **evidence span**.
5. **Direction & Economic Classification (`EmailSemanticsResolver`)**:
   - Computes `flowDirection` (`INFLOW` | `OUTFLOW` | `UNKNOWN`) and `economicClass` cleanly separated from amount extraction.
   - Prevents statement summaries & available balance notifications from entering the ledger; creates only bill reminders via `EmailAlertAndBillParser` when a card bill total + due date exists.
6. **Multi-Factor Confidence & Human Review**:
   - Combines 7 dimension scores into `HIGH` (`>= 0.85` -> auto `CONFIRMED` if category & dedup pass), `MEDIUM` (`0.60..0.84` -> `NEEDS_REVIEW` with evidence snippet), and `LOW` (`< 0.60` -> retained only in `email_messages` / review queue, never polluting confirmed balances).
