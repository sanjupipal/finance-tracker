# `.claude` Engineering Operating System

This directory governs multi-agent execution, reusable skills, persistent project memory, and quality gates for **Finance Tracker AI**. Core project invariants and memory loading live in [CLAUDE.md](file:///home/sanju/Desktop/FNC-app/CLAUDE.md) and [MEMORY.md](file:///home/sanju/Desktop/FNC-app/.claude/MEMORY.md).

---

## 1. Governance & Single Sources of Truth
- **Authority & Escalation:** [DECISION_MATRIX.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DECISION_MATRIX.md)
- **Task Readiness:** [DEFINITION_OF_READY.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_READY.md)
- **Completion Gate:** [DEFINITION_OF_DONE.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_DONE.md)
- **Templates:** `.claude/templates/` (`architecture-decision.md`, `backlog-item.md`, `sprint-management.md`)
- **Reports:** `.claude/reports/` (`architecture/`, `quality/`, `security/`, `releases/`)

No agent may silently override an approved decision in [engineering-decisions.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/engineering-decisions.md) or another role's authority in `DECISION_MATRIX.md`.

---

## 2. Specialist Agents (`.claude/agents/`, 15 Roles)

| Tier | Agent | Primary Responsibility |
|---|---|---|
| **Strategy & Planning** | `product-owner` | Business scope, backlog priority, acceptance criteria |
| | `scrum-master` | Sprint task breakdown, status tracking, blocker routing |
| | `solution-architect` | System boundaries, API/DB design, ADRs, risk review |
| | `lead-engineer` | Cross-team orchestration, sequencing, integration |
| **Technical Leadership** | `backend-technical-lead` | Spring Boot / Java 17 / DTO / repository standards |
| | `frontend-technical-lead` | React 19 / TypeScript / TanStack Query / a11y standards |
| | `ui-ux-design-lead` | `UI_UX_DESIGN_LEAD`: design system, IA, responsive/accessible UI, visual QA; owns all design decisions |
| | `qa-lead` | Test strategy, coverage gates, defect severity, QA sign-off |
| **Implementation** | `database-engineer` | PostgreSQL schema, Flyway `V<n>` migrations, JPA validation |
| | `backend-engineer` | Java services, controllers, DTOs, JUnit 5 tests |
| | `frontend-engineer` | React pages/components, `client.ts` services, Vitest tests |
| | `qa-engineer` | Test execution, defect reproduction, regression verification |
| **Independent Validation** | `code-reviewer` | Read-only diff review (correctness, Checkstyle/ESLint, patterns) |
| | `security-reviewer` | Read-only security, validation, OAuth/CORS, secrets audit |
| | `release-manager` | DoD verification, build/Docker evidence, release reports |

---

## 3. Specialist Skills (`.claude/skills/`, 8 Skills)

| Skill | When to Invoke |
|---|---|
| `fullstack-feature` | End-to-end features spanning DB, backend, frontend, and QA |
| `spring-boot-engineering` | Java 17 / Spring Boot 3.4.4 backend work |
| `react-ui-engineering` | React 19 / TypeScript / Vite / Capacitor UI work |
| `sqlite-flyway-dba` | PostgreSQL schema design and Flyway migrations (skill name is historical) |
| `finance-domain-rules` | `FinanceEngine`, `BigDecimal`, SMS/Gmail ingestion, AI rules |
| `test-and-debug` | JUnit 5, Vitest, reproduction, regression debugging |
| `security-and-code-review` | Security and independent code quality audits |
| `build-deploy-validator` | Gradle/Vite packaging, Docker Compose, endpoint health checks |

---

## 4. Standard Execution Workflow

Invoke **only** the agents relevant to the task:
1. **Clarify & Design (if needed):** `product-owner` (scope/DoR) → `solution-architect` (API/schema/ADR impact).
2. **Coordinate:** `lead-engineer` sequences work (`scrum-master` tracks multi-task sprints).
3. **Implement:** `database-engineer` (migrations before dependent code) → `backend-engineer` & `frontend-engineer` (parallelizable once API contract is fixed; never edit the same file concurrently).
4. **Verify & Review:** `qa-engineer` runs tests → `code-reviewer` & `security-reviewer` inspect diffs → `qa-lead` checks quality gate → `release-manager` verifies DoD for releases.

---

## 5. Persistent Memory & Git Rules
- **Memory Sync:** After meaningful work, update `.claude/memory/*.md`, `.claude/MEMORY.md`, and `.claude/memory/changelog.md` with verified facts only; keep proposals distinct from approved decisions.
- **Git Conventions:** End commit messages with `Co-Authored-By: Claude Code <noreply@anthropic.com>` and PR descriptions with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Preserve unrelated user work.
