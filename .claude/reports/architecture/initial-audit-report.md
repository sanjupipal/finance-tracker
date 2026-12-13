# Initial `.claude` Configuration Audit Report

- **Date:** 2026-12-11
- **Scope:** Complete audit of `.claude/`, root `CLAUDE.md`, `AGENTS.md`, `README.md`, and verification against live source code (`build.gradle.kts`, `frontend/package.json`, `docker-compose.yml`, `src/`, `frontend/src/`).

---

## 1. Existing Inventory (Pre-Restructuring)

### 1.1 Root & Configuration Files
| File | Lines | Purpose | Issues Found |
|---|---|---|---|
| `.claude/CLAUDE.md` | 601 | Claude Code instructions | **Critical duplication**: Sections 17 & 18 duplicated verbatim; Sections 19 & 20 contain prompt meta-instructions pasted into the file. Stale facts (`V1–V7`, `Ollama` / `Spring AI`, `Gradle 8.11.1`, `2 failing DashboardServiceTest`). References non-existent `docs/backlog/`, `docs/sprints/`, `docs/adr/`, `docs/releases/`. |
| `CLAUDE.md` (repo root) | 278 | Root Claude Code entry point | Duplicates lines 1–278 of `.claude/CLAUDE.md` verbatim. Same stale facts and broken `docs/*` references. No reference to `MEMORY.md`. |
| `.claude/README.md` | 201 | Organization overview | Typo `.clauade/` on line 8; references defunct `OmniRoute` gateway (line 188); omits 5 specialist agents (`backend-engineer`, `frontend-engineer`, `database-engineer`, `qa-engineer`, `code-reviewer`) under `[existing specialists...]`; uses old paths (`TEMPLATES/`, root governance files). |
| `.claude/settings.local.json` | 7 | Local Claude permissions | `{"permissions":{"allow":["Agent"]}}` — valid, must preserve untouched. |
| `.claude/worktrees/ios-capacitor-worktree` | — | Git worktree directory | Empty directory registered in `git worktree list` as `prunable`; must preserve untouched. |

### 1.2 Governance & Template Files
| File | Location | Issues Found |
|---|---|---|
| `DECISION_MATRIX.md` | `.claude/` root | Sits in `.claude/` root instead of `.claude/governance/`. Misses `Lead Engineer`, `Backend Engineer`, `Frontend Engineer`, `Database Engineer`, `QA Engineer`, `Code Reviewer` rows; Decision Log still uses placeholder `2024-01-15` dates. |
| `DEFINITION_OF_READY.md` | `.claude/` root | Sits in `.claude/` root; references non-existent `docs/backlog/`. |
| `DEFINITION_OF_DONE.md` | `.claude/` root | Sits in `.claude/` root; references non-existent `docs/releases/`, hardcodes old `./gradlew test` without `npm run lint` or Checkstyle caveat. |
| `TEMPLATES/architecture-decision.md` | `.claude/TEMPLATES/` | Uppercase folder name; missing `Engineering Decisions` log linkage. |
| `TEMPLATES/backlog-item.md` | `.claude/TEMPLATES/` | Uppercase folder name; line 56 references `Developer` instead of specialist engineer; trailing stray ```` ``` ```` on line 58. |
| `TEMPLATES/sprint-management.md` | `.claude/TEMPLATES/` | Uppercase folder name; minor typo `actively` on line 55. |

### 1.3 Agent Inventory (15 Existing Agents)

| Name | Responsibility | Scope | Authority | Dependencies | Overlap | Missing Capabilities | Status |
|---|---|---|---|---|---|---|---|
| `solution-architect` | System architecture, component boundaries, ADRs | Architecture docs, ADR reviews | Component boundaries, API design, DB schema, migration strategy, tech debt | Product Owner, Tech Leads, Security Reviewer | Slight overlap with `lead-engineer` on technical planning | Tool frontmatter (`tools`), escalation to User/MEMORY, accurate ADR location (`.claude/memory/engineering-decisions.md`) | **Improve** |
| `lead-engineer` | Multi-agent orchestration, integration, delivery | Cross-cutting planning & coordination | Task breakdown coordination, merge/integration sequencing | All specialists & reviewers | Overlaps with `scrum-master` (sprint task coordination) & `solution-architect` (design) | Explicit boundary vs `solution-architect` and `scrum-master`; tool frontmatter; memory update hook | **Improve** |
| `product-owner` | Business value, backlog, acceptance criteria, scope | Backlog & acceptance criteria | Business priority, scope definition, acceptance criteria | User, Scrum Master, QA Lead | None significant | Tool frontmatter; realistic artifact locations; explicit DoR link | **Improve** |
| `scrum-master` | Sprint execution, task tracking, blockers | Sprint boards & status tracking | Sprint planning, task assignment, blocker tracking | Product Owner, Lead Engineer | Minor boundary overlap with `lead-engineer` | Tool frontmatter; fix non-existent `docs/sprints/` references | **Improve** |
| `backend-technical-lead` | Spring Boot architecture, API & Java standards | Backend design & standards review | Controller/service/repository/DTO/exception design | Solution Architect, Backend Engineer | Overlaps with `code-reviewer` on Java code review checklists | Tool frontmatter; clear distinction from `code-reviewer` (standards authority vs independent diff review) | **Improve** |
| `frontend-technical-lead` | React architecture, UI standards, API client | Frontend design & standards review | Component/state/form/accessibility/API client patterns | Solution Architect, Frontend Engineer | Overlaps with `code-reviewer` on React checklists | Tool frontmatter; Capacitor iOS awareness; clear distinction from `code-reviewer` | **Improve** |
| `qa-lead` | Test strategy, coverage gates, defect severity | QA strategy & release quality gates | Test strategy, coverage expectations, defect classification, quality gate approval | QA Engineer, Product Owner, Release Manager | Overlaps with `qa-engineer` on defect reproduction & test execution | Tool frontmatter; accurate test baseline (45 backend + 9 frontend tests) | **Improve** |
| `developer` | Generic implementation across backend/frontend/DB | Generic code changes | None distinct in `DECISION_MATRIX.md` | Tech Leads, Engineers | **Full overlap** with `backend-engineer`, `frontend-engineer`, `database-engineer` (its own table delegates every file to those 3!) | Missing from `DECISION_MATRIX.md`; creates split identity in `CLAUDE.md` §17 vs §18 | **Merge & Retire** |
| `backend-engineer` | Java/Spring Boot implementation & backend tests | `src/main/java`, `src/test/java` | Implementation choices within Backend Tech Lead standards | Backend Tech Lead, Database Engineer | Overlapped with `developer` | Stale `V1-V8` rule; missing delegation/escalation rules & tools frontmatter | **Improve** |
| `frontend-engineer` | React 19/TS UI, forms, API services, Vitest tests | `frontend/src`, `frontend/tests` | Implementation choices within Frontend Tech Lead standards | Frontend Tech Lead | Overlapped with `developer` | Missing Capacitor/SMS plugin awareness, tools frontmatter, escalation rules | **Improve** |
| `database-engineer` | SQLite schema, Flyway migrations, JPA validation | `src/main/resources/db/migration/`, entities | Migration implementation within Solution Architect schema | Solution Architect, Backend Engineer | Minor overlap with `backend-engineer` on JPA entities | Stale `V1-V8` limit (actual is `V1-V11`); warns about `validate-on-migrate: false` hazard; tools frontmatter | **Improve** |
| `qa-engineer` | Execute tests, reproduce bugs, verify fixes | Test suites & reproduction | Report test evidence (`PASS/FAIL/BLOCKED/NOT TESTED`) | QA Lead | Overlapped with `qa-lead` on strategy/reproduction | Tools frontmatter; escalation to QA Lead; actual test suite inventory | **Improve** |
| `code-reviewer` | Independent diff review, maintainability, architecture | Read-only diff & code review | Review verdict (`APPROVED/CHANGES_REQUESTED/REJECTED`) | Tech Leads, Solution Architect | Overlaps with Tech Leads (resolved: Tech Leads own standards/design; Code Reviewer owns independent pre-merge diff review) | Missing explicit read-only tools frontmatter; missing check on CreditCard/Mailbox entity leaks | **Improve** |
| `security-reviewer` | Security review, secrets, validation, CORS, headers | Security audit across backend/frontend/docker | Security sign-off / block | Solution Architect, Release Manager | None | **Critical stale assumption**: asks if write endpoints have auth (app intentionally has no auth), misses Google OAuth / OpenRouter / hardcoded fallback secrets in `application.yml` & `docker-compose.yml` | **Improve** |
| `release-manager` | Release readiness, build/deploy evidence, docs | Release checklists & `.claude/reports/releases/` | Release approval & deployment authorization | QA Lead, Security Reviewer, User | None | Tools frontmatter; fix non-existent `docs/releases/`, `docs/deployments/`, `docs/rollbacks/` | **Improve** |

### 1.4 Skill Inventory (8 Existing Skills)

| Name | Scope | Overlap | Stale Technical Assumptions / Gaps | Status |
|---|---|---|---|---|
| `spring-boot-engineering` | Java 17 / Spring Boot backend | Minor overlap with `fullstack-feature` | Claims Spring AI 1.0.0 (Ollama starter) — **removed from `build.gradle.kts`**; missing OpenRouter/OpenCode, new controllers (`CreditCardController`, `MailboxController`, `OAuthCallbackController`) | **Improve** |
| `react-ui-engineering` | React 19 SPA (`frontend/`) | Minor overlap with `fullstack-feature` | Mentions 7 pages; misses `BudgetPage`, `CreditCardsPage`, `MailboxPage`, `SubscriptionsPage`, `AssistantPage`, `HomePage`, and Capacitor iOS plugin (`sms-import.ts`) | **Improve** |
| `sqlite-flyway-dba` | SQLite & Flyway migrations | Minor overlap with `fullstack-feature` | Hardcodes `V1–V7` (actual is `V1–V11`); misses new entities (`Budget`, `CreditCard`, `MailboxConnection`, `FinancialSourceDocument`) and `validate-on-migrate: false` / `clean-on-validation-error: true` configuration risk | **Improve** |
| `finance-domain-rules` | Money math, review state machine, SMS & AI rules | None | References `ImportService` & `RuleEngine`; misses `BudgetService` zero-base budgeting, `SubscriptionService`, `CreditCardService` reward recommendation | **Improve** |
| `security-and-code-review` | Security & architectural compliance | Minor overlap with `code-reviewer`/`security-reviewer` agents | Good note on no-auth; misses OAuth2 callback (`OAuthCallbackController`), hardcoded fallback credentials in `application.yml`/`docker-compose.yml`, and entity-return leaks in `CreditCardController`/`MailboxController` | **Improve** |
| `build-deploy-validator` | Gradle, Vite, Docker Compose, health checks | None | **Completely outdated Docker/AI info**: documents `docker compose --profile ollama` and `qwen2.5:0.5b`, whereas `docker-compose.yml` now has only `backend` + `frontend` and defaults `AI_PROVIDER` to `openrouter` (plus `opencode` / `none`) | **Improve** |
| `test-and-debug` | JUnit 5, Vitest, Checkstyle debugging | None | Documents stale "2 pre-existing failures in `DashboardServiceTest`" — verified fixed (`45/45` backend tests + `9/9` frontend tests currently pass); misses offline Checkstyle cache limitation | **Improve** |
| `fullstack-feature` | End-to-end feature workflow | References `backend`, `frontend`, `database`, `test` | Missing prerequisites/restrictions/failure handling sections; misses referencing `MEMORY.md` and `DECISION_MATRIX.md` | **Improve** |

---

## 2. Verified Drift Between Documentation and Codebase

1. **AI Integration:** `build.gradle.kts` has **no** Spring AI dependency; `docker-compose.yml` has **no** `ollama` or `ollama-init` service. `AssistantLlm` implementations are `OpenRouterAssistantLlm` (default `AI_PROVIDER=openrouter`), `OpenCodeAssistantLlm` (`opencode`), and deterministic fallback (`none`).
2. **Gradle Version:** `gradle/wrapper/gradle-wrapper.properties` specifies **Gradle 8.14.5** (docs claimed `8.11.1`).
3. **Database Migrations:** `src/main/resources/db/migration/` contains **11** migrations (`V1`–`V11`), adding `V8` (`import_batches` auto-create counts), `V9` (`budgets`), `V10` (`mailbox_connections`, `financial_source_documents`), and `V11` (`credit_cards`).
4. **Test Status:** `DashboardServiceTest` was fixed with `@MockBean FinanceEngine`. Verified on 2026-12-11: **45/45** backend tests pass (`./gradlew clean test --offline --no-daemon`) and **9/9** frontend tests pass (`npm test`), plus `npm run lint` and `npm run build` pass.
5. **Frontend Routes & Capacitor:** `frontend/src/app/router.tsx` now serves 13 routes (`/`, `/dashboard`, `/transactions`, `/mailbox`, `/credit-cards`, `/subscriptions`, `/import`, `/review`, `/investments`, `/goals`, `/assistant`, `/settings`, `/budget`) and `frontend/package.json` includes `@capacitor/core` and `@capacitor/ios` (`^8.5.3`).
6. **Checkstyle & Tool Names:** Agent docs previously listed `List` (not a Claude Code tool; replaced with `Glob` / `Grep`).
7. **Missing Persistent Memory:** No `.claude/MEMORY.md` or `.claude/memory/` existed prior to this restructuring.
