---
name: test-and-debug
description: Use when running JUnit 5 or Vitest suites, reproducing failures, writing regression tests, or diagnosing Checkstyle/build issues.
---

# Test and Debug

## Scope
Backend JUnit 5 / `@DataJpaTest` suites (`src/test/java/` — 13 classes, 45 tests) and frontend Vitest suite (`frontend/tests/api.test.ts` — 9 tests).

## Prerequisites & Required References
- Read [MEMORY.md](file:///home/sanju/Desktop/Fnc-app/.claude/MEMORY.md) §2 and [known-issues.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/known-issues.md) (`ISS-001`, `ISS-005`).

## Workflow
1. Reproduce the failure with a targeted test command before editing application code.
2. Inspect the failing test, service, repository, or mock setup.
3. Implement the minimal fix plus a regression test covering the failure mode.
4. Re-run the targeted test and then the full backend and frontend test suites.
5. Report exact observed counts and any blocked checks (e.g., offline Checkstyle `ISS-001`).

## Implementation Standards
- Backend repository slices use `@DataJpaTest`, `@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)`, and SQLite shared-cache URL (`jdbc:sqlite::memory:?cache=shared`).
- `DashboardServiceTest` passes (2/2) by mocking `FinanceEngine` (`ISS-005` tracks replacing deprecated `@MockBean` with `@MockitoBean`).
- Frontend tests run under Vitest + JSDOM (`frontend/vitest.config.ts`).

## Restrictions
- Never relax assertions, skip failing tests, or delete databases to force a green run.
- Never claim "all tests pass" without running them after the final edit.

## Verification Commands
```bash
./gradlew clean test --offline --no-daemon
./gradlew test --tests com.financetracker.ai.service.TransactionServiceTest --offline --no-daemon
cd frontend && npm test
```

## Failure Handling
If `./gradlew` fails in a sandboxed environment due to `~/.gradle` write locks or missing offline Checkstyle JARs (`ISS-001`), report the exact environment block honestly and inspect `build/test-results/test/*.xml` only for historical context, never as a substitute for a post-edit run.

## Expected Deliverables
Reproduction steps, regression test, and post-edit `PASS`/`FAIL`/`BLOCKED` summary with exact counts.
