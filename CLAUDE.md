# Finance Tracker AI — Claude Code Entry Point

> **Source of truth:** Verified codebase (`src/`, `frontend/`, `build.gradle.kts`, `docker-compose.yml`) wins over older docs. Never invent project state, versions, or test results.

## 1. Persistent Memory Loading (Read First)
Always read [.claude/MEMORY.md](file:///home/sanju/Desktop/Fnc-app/.claude/MEMORY.md) at the start of a session, then load only the supporting files needed for your task:
- [architecture.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/architecture.md) — system layers, controllers, entities, AI & ingestion flow
- [tech-stack.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/tech-stack.md) — verified Java 17 / Spring Boot 3.4.4 / Gradle 8.14.5 / React 19.3 / Capacitor 8.5 versions
- [engineering-decisions.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/engineering-decisions.md) — approved ADRs (`DEC-001`+)
- [development-workflow.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/development-workflow.md) — verified build, test, migration, and Docker commands
- [known-issues.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/known-issues.md) — active technical debt (`ISS-001`–`ISS-006`) and environment limits

## 2. Non-Negotiable Engineering Invariants
1. **Financial Precision:** Use `BigDecimal` + `RoundingMode.HALF_UP` in `FinanceEngine` and services only. The LLM never computes totals or writes to SQLite.
2. **Database & Flyway:** SQLite is the single source of truth with `spring.jpa.hibernate.ddl-auto=validate`. **Never edit applied Flyway migrations** (`V1`–`V11+`); add new `V<n>__desc.sql` files only. Never reset user databases as a shortcut.
3. **API & DTO Boundary:** New JSON endpoints belong under `/api/v1` (except legacy `POST /assistant/ask`), use validated `record` DTOs mapped via `DtoMapper`, and keep controllers free of business logic.
4. **Frontend Boundary:** Route all HTTP calls through `frontend/src/services/http/client.ts` (never raw `fetch()` in components). Handle `LoadingState`, `ErrorState`, and `EmptyState`.
5. **Security & Secrets:** Never hardcode, log, or copy API keys, OAuth secrets, or private financial records into code, reports, or `.claude/memory/`.
6. **Honest Verification:** Report command results strictly as `PASS`, `FAIL`, `BLOCKED`, or `NOT TESTED` from post-edit execution.

## 3. Verified Quick Commands
- **Backend tests:** `./gradlew clean test --offline --no-daemon` (or `./gradlew clean build` when online for Checkstyle `10.12.5`)
- **Frontend gate:** `cd frontend && npm run lint && npm test && npm run build`
- **Docker validate:** `docker compose config --quiet`

## 4. Organization, Agents, Skills & Governance
See [.claude/CLAUDE.md](file:///home/sanju/Desktop/Fnc-app/.claude/CLAUDE.md) for the multi-agent operating model, 14 specialist agents (`.claude/agents/`), 8 skills (`.claude/skills/`), and governance rules (`.claude/governance/`).
