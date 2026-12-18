---
name: finance-domain-rules
description: Use when modifying money math, FinanceEngine, SMS/Gmail ingestion, transaction review, budgets, subscriptions, credit cards, goals, or AI assistant rules.
---

# Finance Domain Rules

## Scope
Financial calculation invariants, household data integrity (`P01`/`P02`), ingestion pipelines, and read-only AI behavior.

## Prerequisites & Required References
- Read [MEMORY.md](file:///home/sanju/Desktop/FNC-app/.claude/MEMORY.md) §6 and [architecture.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/architecture.md).
- Inspect `FinanceEngine.java`, `RuleEngine.java`, `ImportService.java`, and `AssistantService.java`.

## Workflow
1. Identify every calculation or ledger mutation affected by the change.
2. Route all totals, percentages, averages, and budget calculations through `BigDecimal` + `RoundingMode.HALF_UP`.
3. Validate reference IDs (`personId`, `accountId`, `categoryId`) against existing records before persisting.
4. Ensure AI providers remain strictly read-only and deterministic paths execute first.
5. Add unit tests verifying rounding, edge cases (zero income/zero target), and duplicate detection.

## Domain Standards
- **Precision:** `BigDecimal` + `RoundingMode.HALF_UP` exclusively in `FinanceEngine` and services (`BudgetService`, `SubscriptionService`, `CreditCardService`, `GoalService`, `InvestmentService`).
- **Transaction Review State Machine:** Ingested transactions start as `NEEDS_REVIEW` or `CONFIRMED` (high-confidence rule match) and support Approve, Reject, and Re-categorize transitions.
- **SMS & Mailbox Ingestion:** `ImportService` hashes messages (SHA-256 in `raw_messages`), filters OTPs (`RuleEngine`), classifies via rules before `AiClassifier` fallback, and deduplicates fingerprints. `MailboxService`/`GmailSyncService` track ingested source documents in `financial_source_documents`.
- **Subscriptions & Budgets:** `SubscriptionService` detects recurring expenses (≥2 occurrences within ±5% amount); `BudgetService` computes monthly category spend vs. budget and zero-base allocation via `FinanceEngine`.
- **AI Invariants:** `AssistantService` resolves summary/category/transaction queries deterministically first; `OpenCodeApiClient` forces `tools-enabled: false`; LLMs never compute totals or write to the database.

## Restrictions
- Never use `double` or `float` for money arithmetic.
- Never grant LLM providers database write access or database-mutating tools.

## Verification Commands
```bash
./gradlew test --tests "com.financetracker.ai.service.*" --offline --no-daemon
```

## Failure Handling
If rounding or state-transition discrepancies arise, isolate with a deterministic JUnit test against `FinanceEngine` or `TransactionService` before touching UI layers.

## Expected Deliverables
Domain-compliant service changes and unit tests proving precision and state-machine invariants.
