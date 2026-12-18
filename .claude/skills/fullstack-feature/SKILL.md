---
name: fullstack-feature
description: Use when implementing an end-to-end feature spanning PostgreSQL/Flyway, Spring Boot APIs, React 19 UI, and QA verification.
---

# Fullstack Feature Development

## Scope
End-to-end feature delivery coordinating database, backend, frontend, QA, and independent review in Finance Tracker AI.

## Prerequisites & Required References
- Read [MEMORY.md](file:///home/sanju/Desktop/FNC-app/.claude/MEMORY.md), [DECISION_MATRIX.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DECISION_MATRIX.md), and [DEFINITION_OF_READY.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_READY.md).
- Inspect the closest existing vertical slice (e.g., `Budget` or `Goal`) across `db/migration/`, `domain/entity/`, `dto/`, `service/`, `controller/api/`, and `frontend/src/`.

## Workflow
1. **Confirm Readiness & Design:** Verify acceptance criteria (`product-owner`) and API/schema impact (`solution-architect`).
2. **Database (`database-engineer` + `sqlite-flyway-dba`):** Create `V<next>__<desc>.sql` (sequential before backend code that uses new columns/tables) and update JPA entities.
3. **Backend (`backend-engineer` + `spring-boot-engineering` + `finance-domain-rules`):** Add `record` DTOs with Jakarta Validation, `DtoMapper` mapping, `@Service` logic (`BigDecimal` + `HALF_UP`), `/api/v1` endpoints, and JUnit 5 tests.
4. **Frontend (`frontend-engineer` + `react-ui-engineering`):** Update `domain.ts`, `services/api/<feature>.ts` via `client.ts`, feature page with TanStack Query + RHF/Zod + UI states, `router.tsx`, `Navigation.tsx`, and Vitest tests.
5. **Verification & Review (`qa-engineer`, `code-reviewer`, `security-reviewer`, `qa-lead`):** Run backend + frontend suites, perform independent diff & security reviews, and confirm [DEFINITION_OF_DONE.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_DONE.md).
6. **Memory Sync:** Update `.claude/MEMORY.md` and `.claude/memory/` if architecture, migrations, or decisions changed.

## Restrictions
- Never parallelize edits to the same files or implement backend/JPA code before its dependent Flyway schema is defined.
- Never leave entities exposed at REST boundaries or raw `fetch()` calls in React components.

## Verification Commands
```bash
cd Backend && ./gradlew clean test --offline --no-daemon
cd frontend && npm run lint && npm test && npm run build
docker compose config --quiet
```

## Failure Handling
On any test, migration, or review failure, stop progression to release, fix the root cause in the owning layer, and re-run verification across affected layers.

## Expected Deliverables
Working full-stack slice with tests, independent review sign-off, verified command evidence, and updated project memory.
