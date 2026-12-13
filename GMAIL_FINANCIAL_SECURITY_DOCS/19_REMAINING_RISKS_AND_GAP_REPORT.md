# 19. Remaining Risks, Environment Dependencies & Honest Gap Register

**Date:** 2026-12-13

---

| Area | Status | Honest Operational Assessment |
|---|---|---|
| **Live Google Gmail OAuth Sync (>500 real mailbox emails)** | **PARTIAL / ENVIRONMENT-GATED** | Full pagination (`maxResults=500`, `nextPageToken`), `historyId` incremental sync (`history.list`), stale `404` recovery, `attachments.get`, and `429/5xx` backoff are implemented and verified with an offline deterministic `GmailApiTransport` across `1..5,250` synthetic emails. Live Google API execution requires valid `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_TOKEN_ENCRYPTION_KEY`, and interactive browser consent against a real Gmail account. |
| **Indian Bank PDF Password Templates** | **PARTIAL** | 10 documented templates (HDFC Bank/CC, ICICI, SBI Card, Axis, Kotak, IDFC FIRST, IndusInd, Yes Bank, Federal) are cataloged with confidence indicators plus Manual & Email-Hint modes. Banks frequently change portal formulas across account tiers (e.g., SBI OnlineSBI vs YONO, PNB account vs DOB); passwordless guessing is intentionally NOT performed. |
| **Optional Local LLM Secondary Classification** | **OPTIONAL / ENVIRONMENT-GATED** | `FinancialEmailIntelligenceEngine` uses deterministic sender + multi-amount + 28-type rule classification as primary authority so financial accuracy never depends on model availability. Local LLM remains strictly secondary/optional behind `AI_PROVIDER`. |
| **SQLite Multi-Writer Concurrency** | **PARTIAL** | SQLite WAL mode (`busy_timeout=5000`, Hikari `maximum-pool-size=4`) and chunked per-50-message commits handle single-household concurrency well; for multi-user cloud multi-tenant SaaS scale, PostgreSQL migration is recommended in future roadmap. |
| **Container Non-Root Volume Permissions** | **VERIFIED DESIGN** | `Dockerfile` runs as `appuser` (`uid=10001`). Note: if an existing named Docker volume `finance_data` was previously created under `root`, inspect logs on startup or `chown` `/app/data` once if SQLite reports read-only volume permissions on upgrade. |
