---
name: finance-domain-rules
description: Business logic rules for household finance calculations, BigDecimal precision, transaction review state machine, SMS rule-first parsing, and AI invariants.
---

# Finance Domain Rules

Use this skill when implementing or modifying financial logic, transaction processing, import parsing, goal contributions, or AI assistant interactions in Finance Tracker AI.

## Core Domain Rules

1. **Precise Financial Math**:
   - Money calculations must use `BigDecimal` with `RoundingMode.HALF_UP` exclusively (`FinanceEngine`, services, and tool beans).
   - The AI model **never** computes totals and **never** writes to the database.

2. **Transaction Review State Machine**:
   - Ingested transactions start as `NEEDS_REVIEW` (low confidence or unconfirmed match) or `CONFIRMED` (high confidence ≥ 0.85 with valid rules and categories).
   - Review queue supports one-click **Approve**, **Reject**, or **Re-categorize** actions updating the transaction status and category.

3. **SMS Ingestion Pipeline**:
   - `ImportService` splits raw message blocks, calculates SHA-256 hashes (`raw_messages`), ignores OTPs (`RuleEngine.shouldIgnore`), parses amounts/merchants via rules or AI classifier fallback, detects fingerprint duplicates (±2h), and assigns review status.

4. **AI Assistant Invariants**:
   - Deterministic answers take priority; AI models polish responses using deterministic data as the absolute source of truth.
   - All tool beans (`getMonthlyFinancialSummary`, `getCategorySpend`, `searchTransactions`) are read-only.
