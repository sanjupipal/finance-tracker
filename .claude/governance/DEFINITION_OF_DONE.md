# Definition of Done (DoD)

A task or release candidate is **Done** only when all applicable criteria below are satisfied with verified command/inspection evidence.

## Checklist

1. **Acceptance Criteria Verified**
   - All acceptance criteria are satisfied and backed by concrete evidence.
2. **Architecture & Code Standards**
   - Follows layer boundaries (Controller → Service → Repository), record DTOs with Jakarta Validation, `DtoMapper` boundary, and `BigDecimal` + `RoundingMode.HALF_UP` in `FinanceEngine`/services.
   - Checkstyle rules (`checkstyle.xml`: max 300 lines, no unused imports, no star imports) and frontend ESLint/TypeScript checks respected.
   - Independent review by `code-reviewer` (or appropriate Technical Lead) has no unresolved blocking findings.
3. **Database & Migrations**
   - Applied Flyway migrations (`V1`–`V11+`) are untouched.
   - New schema changes use a new `V<n>__desc.sql` migration and validate cleanly against Hibernate `ddl-auto=validate`.
4. **Automated Tests & Build**
   - Backend tests pass (`./gradlew clean test --offline` or `./gradlew clean build` when online).
   - Frontend lint, tests, and production build pass (`cd frontend && npm run lint && npm test && npm run build`).
   - New regression tests added for bug fixes and new behaviors.
   - Results reported honestly as `PASS`, `FAIL`, `BLOCKED`, or `NOT TESTED` (with scope noted).
5. **Security & Privacy**
   - No hardcoded secrets, tokens, or credentials introduced.
   - Security-sensitive changes signed off by `security-reviewer`.
6. **Memory & Documentation Updated**
   - Meaningful long-term facts, decisions, known issues, or workflow changes updated in `.claude/memory/` and `.claude/MEMORY.md` per the memory update policy.
7. **Release Evidence (for Releases)**
   - Release verification report recorded under `.claude/reports/releases/`.
   - Docker Compose configuration validated (`docker compose config`) if deployment files changed.

## Owner

**QA Lead** (`qa-lead`) owns quality gate verification; **Release Manager** (`release-manager`) owns final DoD compliance sign-off for releases.
