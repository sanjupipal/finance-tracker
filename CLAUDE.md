# Finance Tracker AI — Claude Code Entry Point

> **Source of truth:** Verified codebase (`Backend/src/`, `frontend/`, `Backend/build.gradle.kts`, `docker-compose.yml`) wins over older docs. Never invent project state, versions, or test results.

## 1. Persistent Memory Loading (Read First)
Always read [.claude/MEMORY.md](file:///home/sanju/Desktop/FNC-app/.claude/MEMORY.md) at the start of a session, then load only the supporting files needed for your task:
- [architecture.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/architecture.md) — system layers, controllers, entities, AI & ingestion flow
- [tech-stack.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/tech-stack.md) — verified Java 17 / Spring Boot 3.4.4 / Gradle 8.14.5 / React 19.3 / Capacitor 8.5 versions
- [engineering-decisions.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/engineering-decisions.md) — approved ADRs (`DEC-001`+)
- [development-workflow.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/development-workflow.md) — verified build, test, migration, and Docker commands
- [known-issues.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/known-issues.md) — active technical debt (`ISS-001`–`ISS-006`) and environment limits

## 2. Non-Negotiable Engineering Invariants
1. **Financial Precision:** Use `BigDecimal` + `RoundingMode.HALF_UP` in `FinanceEngine` and services only. The LLM never computes totals or writes to the database.
2. **Database & Flyway:** PostgreSQL 16 is the single source of truth with `spring.jpa.hibernate.ddl-auto=validate`. **Never edit applied Flyway migrations** (`V1`–`V26`+ in `Backend/src/main/resources/db/migration/`); add new `V<n>__desc.sql` files only, in PostgreSQL syntax. Never reset user databases as a shortcut.
3. **API & DTO Boundary:** New JSON endpoints belong under `/api/v1` (except legacy `POST /assistant/ask`), use validated `record` DTOs mapped via `DtoMapper`, and keep controllers free of business logic.
4. **Frontend Boundary:** Route all HTTP calls through `frontend/src/services/http/client.ts` (never raw `fetch()` in components). Handle `LoadingState`, `ErrorState`, and `EmptyState`.
5. **Security & Secrets:** Never hardcode, log, or copy API keys, OAuth secrets, or private financial records into code, reports, or `.claude/memory/`.
6. **Honest Verification:** Report command results strictly as `PASS`, `FAIL`, `BLOCKED`, or `NOT TESTED` from post-edit execution.

## 3. Verified Quick Commands
- **Backend tests:** `cd Backend && ./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon` (needs Docker: tests use Testcontainers `postgres:16-alpine`)
- **Frontend gate:** `cd frontend && npm run lint && npm test && npm run build`
- **Docker validate:** `docker compose config --quiet`

## 4. Organization, Agents, Skills & Governance
See [.claude/CLAUDE.md](file:///home/sanju/Desktop/FNC-app/.claude/CLAUDE.md) for the multi-agent operating model, 14 specialist agents (`.claude/agents/`), 8 skills (`.claude/skills/`), and governance rules (`.claude/governance/`).

## 5. Multi-Agent Execution & Output Management

### 5.1 Model Assignment
Use Claude Code model tiers through OmniRoute:
- Opus: Architecture, complex debugging, security and final reviews.
- Sonnet: Backend, frontend, database, integration and implementation.
- Haiku: Simple QA checks, documentation updates, summaries and routine analysis.

Do not assume model tier aliases are configured correctly. Verify actual OmniRoute routing before execution.

### 5.2 Output Management
- Keep agent responses concise and task-focused.
- Never return complete source files unless explicitly requested.
- Modify repository files directly.
- Return changed file paths instead of embedding entire implementations.
- Never forward complete agent conversation histories.
- Summarize sub-agent findings before passing them to another agent.
- Save detailed analysis and logs in appropriate project files.
- Split large tasks into smaller independently verifiable tasks.

Recommended response budgets (soft targets):
- Architect: 3,000 tokens.
- Developers: 5,000 tokens.
- QA: 2,000 tokens.
- Reviewer: 2,500 tokens.
- Orchestrator: 4,000 tokens.

These are workflow targets, not API-enforced limits.

### 5.3 Parallel Execution
- Delegate only independent tasks in parallel.
- Define file ownership before parallel implementation.
- Never allow multiple agents to modify the same files concurrently without coordination.
- Establish API and DTO contracts before backend/frontend integration.
- Run integration tests after parallel work is merged.

### 5.4 Context Management
- Inspect context usage before starting large tasks.
- Avoid repeatedly loading complete project documentation.
- Load only relevant memory and source files.
- Compact context before it becomes critically full.
- Preserve task progress in a checkpoint document.
- Never treat context compaction as successful task completion.

### 5.5 Recovery and Continuation
When approaching output or context limits:
1. Stop expanding the response.
2. Save completed implementation changes.
3. Record completed and pending tasks.
4. Record modified files and test results.
5. Identify the next exact execution step.
6. Resume from the checkpoint without repeating completed work.

### 5.6 Agent Completion Contract
Every agent must return:
- Status: PASS / FAIL / BLOCKED / NOT TESTED.
- Task summary.
- Changed files.
- Tests actually executed.
- Outstanding issues.
- Dependencies or blockers.

Never claim successful implementation or verification without evidence.

## 6. Deployment & Production Safety

- Never deploy without validating the active environment and target.
- Never expose secrets in logs or generated reports.
- Verify database configuration and migration compatibility.
- Run backend and frontend quality gates before deployment.
- Verify health endpoints after deployment.
- Distinguish local, staging and production configuration.
- Never delete production data as a debugging shortcut.

## 7. Final Project Completion Rule

A task is complete only when:
1. Requirements are implemented.
2. Relevant tests have executed.
3. Regressions have been checked.
4. Changed files are documented.
5. Remaining limitations are explicitly reported.