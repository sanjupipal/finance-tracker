# Architecture Refactoring Report

**Date:** 2026-12-12  

---

## 1. Controller Layer Purification (Thin REST Controllers)

All `@RestController` handlers now delegate strictly to services without direct `JdbcTemplate`, repository entity queries, or JPA entity construction/serialization:

| Controller | Violation Removed | Clean Delegation |
|---|---|---|
| [HealthController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/HealthController.java) | Removed `JdbcTemplate` and `"SELECT 1"` SQL from controller | Delegates to `ReferenceService.isDatabaseHealthy()` |
| [WealthApiController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/WealthApiController.java) | Removed `JpaTransactionRepository`, `DuplicateCandidateRepository`, `MailboxConnectionRepository` & in-memory `.size()` filtering | Delegates to new [InboxService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/InboxService.java) using SQL `COUNT` queries |
| [CreditCardController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/CreditCardController.java) | Removed `CreditCard` entity construction (`toEntity`) and `DtoMapper::toView` mapping from controller | Delegates purely to `CreditCardService.*CardView` DTO methods |
| [FloatingChatController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/FloatingChatController.java) | Removed `ChatMessage` JPA entity access and `ObjectMapper` JSON metadata parsing from controller | Delegates to `ConversationService.getRecentMessagesView(id)` |
| [LedgerApiController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/LedgerApiController.java) | Removed `TagRepository` direct injection | Delegates `GET /api/v1/tags` to `ReferenceService.tags()` |
| [ApiController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/ApiController.java) | Removed multi-service `getBriefing` composition & `SubscriptionService` shim | Delegates `/assistant/briefing` to `DashboardService.assistantBriefing()` and `/subscriptions` to `BillService` |

---

## 2. Business Logic Deduplication & Performance Optimization

- **Shared SQL & Money Helper:** Extracted [SqlFilterHelper.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/domain/engine/SqlFilterHelper.java) (`personClause`, `appendPersonClause`, `toBigDecimal`), eliminating duplicated money parsing / double conversion in `BudgetService`, `InsightsService`, and `RagComparisonHelper`.
- **N+1 / Full-Table Scan Fixes:**
  - [DuplicateResolutionService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/DuplicateResolutionService.java): Replaced per-candidate `txRepo.findById()` loop (`N+1` queries) in `listPending()` with a single batched `txRepo.findAllById(...)` lookup.
  - [MailboxService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/MailboxService.java): Replaced full-table `findAllByOrderByCreatedAtDesc()` Java filtering in `markDisconnectedAndPurge` with indexed `documentRepo.findByConnectionId(...)`.
  - [InboxService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/InboxService.java): Replaced full-row entity loads with indexed `countByStatus(...)` and `countByStatusIn(...)` queries.
- **Validation Tightening:** Added `ResourceNotFoundException` (extending `IllegalArgumentException` for backward unit-test safety while emitting HTTP `404`), plus `@DecimalMin("0.00")` validation on `AccountService.UpdateBalanceRequest.creditLimit`.
