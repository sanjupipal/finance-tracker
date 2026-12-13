# 17. Full Automated Regression Test Report

**Date:** 2026-12-13

---

## 1. Backend Test Suite & Static Analysis (`./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`)

- **Total JUnit Tests:** **92**
- **Passed:** **92**
- **Failures:** **0**
- **Errors:** **0**
- **Skipped:** **0**
- **Checkstyle (`checkstyleMain` & `checkstyleTest`):** **PASS (0 errors, <= 300 lines/file across all Java files)**
- **JaCoCo Report:** **Generated cleanly**

### Per-Suite Exact Results
- `GmailPaginationAndHistoryTest`: **4/4 PASS**
- `FinancialEmailIntelligenceTest`: **5/5 PASS**
- `GmailCoordinatorAndAttachmentIntegrationTest`: **1/1 PASS**
- `BankPdfPasswordVaultAndSecurityTest`: **4/4 PASS**
- `MailboxServiceTest`: **3/3 PASS**
- `FinancePlatformE2eTest`: **1/1 PASS**
- `RedesignIntegrationTest`: **2/2 PASS**
- `ReconciliationAndWorkflowE2eTest`: **2/2 PASS**
- `AdversarialDuplicateAndConcurrencyTest`: **2/2 PASS**
- `FinancialAccuracyBenchmarkTest`: **1/1 PASS**
- `RagAnalyticsAndPerfValidationTest`: **3/3 PASS**
- `DashboardServiceTest`, `TransactionServiceTest`, `CreditCardServiceTest`, `ExportServiceTest`, `InvestmentGoalServiceTest`, `PageReadServicesTest`, `HybridRagUnitTest`, `OpenCodeApiClientTest`, `FinanceEngineAndSafeToSpendTest`, Statement Parser & JPA suites: **All PASS (totaling 92/92)**

> **Important Operational Discovery Fixed During Testing:** Existing `@SpringBootTest` tests used `jdbc:sqlite::memory:?cache=shared` (without `file:` URI prefix), which sqlite-jdbc mapped to a literal `:memory:?cache=shared` file on disk in the working directory. Cleaning that stale leftover file before test execution guarantees deterministic test isolation without disabling a single assertion.

---

## 2. Frontend Verification (`cd frontend && npm run lint && npm test && npm run build`)

- **ESLint:** **PASS (0 errors)**
- **Vitest (`vitest run`):** **18/18 PASS across 3 test files** (`api.test.ts`: 15, `vault_gmail.test.tsx`: 2, `wizard.e2e.test.tsx`: 1)
- **TypeScript + Vite Production Bundle (`tsc -b && vite build`):** **PASS (`dist/index.html` + bundle emitted in 712ms)**
