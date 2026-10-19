---
name: test-and-debug
description: Guidelines for running tests, reproducing failures, fixing backend/frontend bugs, and verifying fixes with JUnit 5, Vitest, and Gradle.
---

# Test and Debug

Use this skill when diagnosing bugs, writing unit/integration tests, or verifying bug fixes across the Java backend and React frontend.

## Testing & Debugging Workflow

1. **Reproduce & Inspect**:
   - Locate failing tests or reproduce reported issues using targeted test runs.
   - Note pre-existing test states (e.g., the 2 pre-existing failures in `DashboardServiceTest` due to `@DataJpaTest` slice limitations with `FinanceEngine`).

2. **Backend Testing (`./gradlew test`)**:
   - Run unit/repository tests: `./gradlew clean test`.
   - Run a single test class or method: `./gradlew test --tests com.financetracker.ai.service.TransactionServiceTest`.
   - Ensure repository slice tests use proper annotations (`@DataJpaTest`, `@AutoConfigureTestDatabase(replace = NONE)`, SQLite in-memory/shared cache properties).

3. **Frontend Testing (`npm test`)**:
   - Run Vitest tests: `cd frontend && npm test`.
   - Verify HTTP client mock tests (`frontend/tests/api.test.ts`).

4. **Honest Reporting**:
   - Never claim all tests pass if failures exist; report actual test execution results honestly.
   - Verify fixes thoroughly with regression tests before marking tasks complete.
