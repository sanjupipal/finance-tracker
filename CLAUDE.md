# Finance Tracker AI — Claude Code Engineering Instructions

This file provides core guidance, architecture rules, and workflows to Claude Code when working in this repository. **Follow these instructions strictly.**

---

## 1. Project Mission & Scope
Finance Tracker AI is a monolithic household finance management application for a two-person household (`P01`/`P02`), featuring income/expense tracking, SMS message ingestion with a rule-first + AI classification pipeline, deterministic financial calculations (`BigDecimal`), investments, goals, an AI assistant, and JSON backup persistence in local **SQLite** via **Flyway** migrations (`V1`–`V7`).

---

## 2. Verified Repository Structure & Architecture
- **Backend:** Spring Boot 3.4.4, Java 17, Gradle 8.11.1, Spring AI 1.0.0 (Ollama starter).
- **Persistence:** SQLite + Flyway (`V1`–`V7`), Spring Data JPA (Hibernate community `SQLiteDialect`) alongside legacy `JdbcTemplate` repositories (`TransactionRepository`, `ReferenceRepository`).
- **Frontend:** React 19, TypeScript, Vite, TanStack Query, React Hook Form + Zod, Node 22. Served by Nginx on port `3000`, communicating with backend `/api/*` proxies.
- **Three UI Surfaces (One Spring Boot Deployable):**
  1. Thymeleaf SSR (server-rendered HTML views on port `8080`, fully functional).
  2. JSON REST API (`/api/v1`), consumed by the React SPA.
  3. React SPA (primary UI on port `3000`).

---

## 3. Source-of-Truth & Repository Discovery Rules
- **Code wins:** Where documentation (including older README notes or comments) conflicts with the codebase, the verified code wins.
- **Inspect before editing:** Read existing source files, controllers, services, repositories, DTOs, and frontend components before modifying them.
- **Trace the full path:** Trace features across their complete execution path (UI → API client → controller → service → repository → database).

---

## 4. Non-negotiable Engineering Principles
- **Financial Precision:** All money math uses `BigDecimal` + `RoundingMode.HALF_UP` inside `FinanceEngine` and service layers only. The AI model never computes totals and never writes to the database.
- **Database & Persistence:** SQLite is the single source of truth with `spring.jpa.hibernate.ddl-auto=validate`. Every schema change requires a new versioned Flyway migration (`V<n>__desc.sql`). **Never edit an applied migration.** Never reset the database as a debugging shortcut.
- **API Boundary & DTOs:** Validated Java `record` DTOs with Jakarta Validation. Entities never cross the service boundary (converted explicitly via `DtoMapper`). No business logic in controllers.
- **Backward Compatibility:** Preserve existing API inputs, outputs, status codes, and endpoint paths unless explicitly authorized.

---

## 5. Java & Spring Boot Conventions
- **Language Level:** Java 17.
- **Build / Test Commands:**
  - Build & Package: `./gradlew clean build`
  - Run Application: `./gradlew bootRun` (serves `:8080`)
  - Run Tests: `./gradlew clean test` (JUnit 5, Checkstyle, JaCoCo; note: 2 pre-existing test failures in `DashboardServiceTest` due to `JdbcTemplate` requirement in `@DataJpaTest`).
  - Run single test: `./gradlew test --tests com.financetracker.ai.service.TransactionServiceTest`
- **Checkstyle:** Adhere to `checkstyle.xml` (no unused imports, no star imports, 300-line file-length limit).

---

## 6. React Frontend Conventions
- **Commands:**
  - Install Dependencies: `cd frontend && npm ci`
  - Run Dev Server: `cd frontend && npm run dev` (serves `:5173`)
  - Build Production Bundle: `cd frontend && npm run build` (`tsc -b && vite build`)
  - Run Tests: `cd frontend && npm test` (Vitest)
  - Lint / Format: `cd frontend && npm run lint` / `npm run format:check`
- **API Client:** Use centralized HTTP client (`frontend/src/services/http/client.ts`) pointing to `/api/v1`. Never call raw `fetch()` in components.
- **State & Forms:** TanStack Query for server state; React Hook Form + Zod for validation. Handle loading, empty, validation, error, and success states in the UI.

---

## 7. SQLite & Flyway Migration Safety
- Hibernate `ddl-auto` is set to `validate`. Schema updates must be done via explicit versioned Flyway SQL migrations.
- Never delete or modify applied migration scripts (`V1` through `V7`). Add new migrations (`V8__...`) for additions.

---

## 8. Financial Domain Integrity
- Households (`P01`, `P02`), accounts, categories, transactions, SMS import batching, review queue (`NEEDS_REVIEW`), goals, and investments must adhere strictly to established domain rules and `FinanceEngine` arithmetic rules.

---

## 9. AI, Agent, & Provider Integration
- **LLM Backends (`AssistantLlm`):** Selected via `AI_PROVIDER` env var (`ollama` default via Spring AI, `opencode` for OpenCode server API on `:4096`, or `none`).
- AI model outputs are untrusted input. The AI cannot write to SQLite, create IDs, or compute financial totals.
- Graceful degradation: The application functions fully even when model servers are offline.

---

## 10. Security & Privacy
- Keep credentials and secrets out of source code, logs, and reports.
- Do not print private financial records or sensitive configuration values in AI outputs.
- Validate all inputs on backend write paths using Jakarta Validation.

---

## 11. API Contracts & Backward Compatibility
- New JSON endpoints go under `/api/v1` in `ApiController` (except `POST /assistant/ask`).
- Maintain existing routes and DTO contracts to avoid breaking the React SPA or Thymeleaf SSR UI.

---

## 12. Testing & Verification Requirements
- Add regression tests for bug fixes and financial calculations.
- Run relevant test suites (`./gradlew clean test`, `npm test`) after changes.
- Report verification honestly, distinguishing PASS, FAIL, BLOCKED, and NOT TESTED. Never claim success without evidence.

---

## 13. Build & Deployment Procedures
- **Docker:**
  - Validate Compose: `docker compose config` / `docker compose --profile ollama config`
  - Start Stack (Backend + Frontend, no Ollama): `docker compose up -d`
  - Start Full Stack (with Ollama & init): `docker compose --profile ollama up -d`
  - View Logs: `docker compose logs -f backend`

---

## 14. Mandatory Workflow & Specialist Skills
When tackling specific tasks, invoke the corresponding specialist skill using the `Skill` tool:
- `fullstack-feature`: Implementing end-to-end features across backend and React SPA.
- `spring-boot-engineering`: Backend Spring Boot, services, controllers, DTO mapping.
- `react-ui-engineering`: React components, TanStack Query, forms, validation, styling.
- `sqlite-flyway-dba`: Database schema design, Flyway migrations, SQLite constraints.
- `finance-domain-rules`: Monetary precision, `FinanceEngine`, transaction imports, rules.
- `test-and-debug`: Writing tests, debugging test failures, Checkstyle compliance.
- `security-and-code-review`: Security checks, input validation, vulnerability review.
- `build-deploy-validator`: Docker builds, Gradle packaging, verification, deployment.

---

## 15. Git & Change-Management Rules
- Commit messages: End with `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- PR descriptions: End with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Preserve unrelated user changes and never discard work without authorization.

---

## 16. Completion Criteria & Reporting Format
- Verify all changes before declaring completion.
- State clearly what was changed, what tests were run, and the exact verification outcomes.

---

## 17. Multi-Agent Workflow & Specialist Delegation

### Agent Delegation Matrix

| Task | Agent | Invocation |
|------|-------|------------|
| Fullstack feature | `fullstack-feature` skill | `Skill("fullstack-feature")` |
| Backend Spring Boot | `backend-engineer` agent | `Agent("backend-engineer")` |
| React Frontend | `frontend-engineer` agent | `Agent("frontend-engineer")` |
| Database/FLyway | `database-engineer` agent | `Agent("database-engineer")` |
| QA/Testing | `qa-engineer` agent | `Agent("qa-engineer")` |
| Security Review | `security-reviewer` agent | `Agent("security-reviewer")` |
| Code Review | `code-reviewer` agent | `Agent("code-reviewer")` |
| Orchestration | `lead-engineer` agent | `Agent("lead-engineer")` |

### Multi-Agent Workflow Template

```
1. Lead agent understands and clarifies task
2. Inspects relevant code and identifies dependencies
3. Creates implementation plan
4. Delegates independent tasks to specialists
5. Integrates changes and resolves conflicts
6. Runs tests and build checks
7. Requests independent code review
8. Reports completion with verification status
```

### Parallel Execution Guidelines

- **Parallel safe**: Backend service, Frontend component, Database migration
- **Sequential required**: Database migration before service that uses new schema
- **Sequential required**: Code review passes before merge/deployment

### Agent invocation rules
- Use `Agent("agent-name")` for specialist agents
- Use `Skill("skill-name")` for workflow skills
- Spawn parallel agents in single tool call for independent tasks
- Never spawn agents without clear delegation boundaries

---

## 18. Multi-Agent Engineering Organization

### Organization Structure

```
Product Owner
    ↓
Scrum Master
    ↓
Solution Architect
    ↓
┌─────────────────────────────────────────────────┐
│  Technical Leads                                │
│  ├── Backend Technical Lead                     │
│  ├── Frontend Technical Lead                    │
│  └── QA Lead                                    │
└─────────────────────────────────────────────────┘
    ↓
┌─────────────────────────────────────────────────┐
│  Development Team                               │
│  ├── Developer Agent                            │
│  ├── Security Reviewer                          │
│  └── Release Manager                            │
└─────────────────────────────────────────────────┘
```

### Agent Definitions

| Agent | Purpose | Invocation |
|-------|---------|------------|
| `product-owner` | Business value, backlog, acceptance criteria | `Agent("product-owner")` |
| `scrum-master` | Sprint planning, progress tracking | `Agent("scrum-master")` |
| `solution-architect` | System architecture, ADRs | `Agent("solution-architect")` |
| `backend-technical-lead` | Spring Boot, API standards | `Agent("backend-technical-lead")` |
| `frontend-technical-lead` | React, component patterns | `Agent("frontend-technical-lead")` |
| `qa-lead` | Test strategy, quality gates | `Agent("qa-lead")` |
| `release-manager` | Release readiness, deployment | `Agent("release-manager")` |
| `developer` | Implementation tasks | `Agent("developer")` |
| `security-reviewer` | Security assessment | `Agent("security-reviewer")` |
| `lead-engineer` | Orchestration & coordination | `Agent("lead-engineer")` |

### Decision Rights

| Decision Type | Owner |
|---------------|-------|
| Business priority | Product Owner |
| Sprint coordination | Scrum Master |
| System architecture | Solution Architect |
| Backend engineering | Backend Technical Lead |
| Frontend engineering | Frontend Technical Lead |
| Test strategy | QA Lead |
| Release approval | Release Manager |

### Engineering Governance

| Document | Location | Purpose |
|----------|----------|---------|
| Definition of Ready | `.claude/DEFINITION_OF_READY.md` | Backlog item readiness |
| Definition of Done | `.claude/DEFINITION_OF_DONE.md` | Completion criteria |
| Decision Matrix | `.claude/DECISION_MATRIX.md` | Authority grid |

### Project Management Artifacts

| Artifact | Location | Purpose |
|----------|----------|---------|
| Backlog | `docs/backlog/` | User stories with acceptance criteria |
| Sprint Board | `docs/sprints/` | Current sprint task state |
| ADR | `docs/adr/` | Architecture decisions |
| Release Notes | `docs/releases/` | Deployment documentation |

### Delivery Workflow

1. **User submits idea** → Product Owner clarifies requirements
2. **Product Owner creates backlog** → User approves scope
3. **Scrum Master proposes sprint** → Dependency-aware tasks
4. **Solution Architect reviews design** → ADR recorded
5. **Tech Leads assign tasks** → Developer agents implement
6. **Independent reviews** → QA, Security, Architecture
7. **Release Manager verifies** → DoD compliance checked
8. **Deployment** → Approved release deployed

### Documentation Templates

| Template | Location |
|----------|----------|
| Backlog Item | `.claude/TEMPLATES/backlog-item.md` |
| Sprint Board | `.claude/TEMPLATES/sprint-management.md` |
| ADR | `.claude/TEMPLATES/architecture-decision.md` |

### Setup & Usage

1. **Organize tasks**: Use Product Owner agent for backlog items
2. **Plan sprints**: Use Scrum Master for sprint planning
3. **Implement**: Use Developer agent for implementation tasks
4. **Review**: Use Security, QA, or Technical Leads for reviews
5. **Release**: Use Release Manager for deployment readiness

### Limitations

- Agents are invoked per-session and do not retain state
- Project management artifacts must be version-controlled
- Some complex decisions may require human approval
- No automatic production deployment (requires explicit authorization)
