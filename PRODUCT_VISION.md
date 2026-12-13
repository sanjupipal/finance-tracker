# Product Vision — Finance Tracker AI

## 1. Vision Statement
Transform Finance Tracker AI from a collection of disconnected ledger modules into **one cohesive, intelligent, deterministic personal finance companion** for Indian households—uniting automated multi-channel transaction discovery, cashflow & net worth clarity, zero-base planning, actionable financial intelligence, and an evidence-grounded AI assistant in a single responsive interface.

## 2. Core Product Principles
1. **Goal-Oriented Simplicity over Module Sprawl**: Organize around the questions a household actually asks (*Where do I stand? What happened to my money? Am I on plan? What changed? What do I own and owe?*) rather than database tables.
2. **Deterministic Financial Truth**: Every monetary calculation uses `BigDecimal` (`RoundingMode.HALF_UP`) inside `FinanceEngine` and domain services. The AI assistant never computes totals, never fabricates returns, and never writes directly to SQLite.
3. **Closed-Loop Connected Workflows**: Every ingestion surface feeds the Review Queue and Ledger; every Dashboard metric, Budget envelope, and Financial Insight routes directly to the underlying transactions; every AI answer cites verifiable transactions and documents.
4. **Honest Valuation & Anti-Fabrication**: Liquid balances, credit card statement dues, and investment contributions reflect recorded truth only—never simulated market returns or synthetic runway numbers.
5. **Local-First Resilience & Security**: Full functionality offline (rule-first parsing, SQLite FTS5 hybrid retrieval, deterministic RAG summaries) with AES-256-GCM encrypted OAuth tokens, prompt-injection barriers (`<untrusted_evidence>`), and zero ungrounded numbers.

## 3. Target Experience Outcomes

| User Goal | Unified Platform Capability |
|---|---|
| **Understand complete financial position** | **Overview (`/`)** + **Wealth (`/wealth`)**: Income, Net Expenses, Savings Rate, 3-mode Safe-to-Spend, Household Net Worth, and upcoming 15-day obligations. |
| **Capture & organize transactions effortlessly** | **Transactions (`/transactions`)**: Global `+ Add Transaction` drawer, Gmail OAuth sync, PDF/CSV/SMS ingestion, 3-tier confidence Review Queue, duplicate resolution, splits, tags, and rule learning. |
| **Monitor budgets, bills & goals together** | **Planning (`/planning`)**: Zero-base monthly budget envelopes connected to committed bills and goal targets, candidate-matched bill payments, and auto-completing savings goals. |
| **Investigate anomalies & spending patterns** | **Insights (`/insights`)**: Month-over-month comparisons, category spikes, outlier alerts, repeated merchants, liquid runway, and month-end pace forecast with direct transaction drill-downs. |
| **Ask natural questions anywhere** | **AI Assistant (`/assistant` & `FloatingChat`)**: Context-aware copilot inheriting active household/period filters, supporting Type A/B/C hybrid RAG with clickable transaction & document citations. |
