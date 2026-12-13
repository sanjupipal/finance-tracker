# Decision Matrix

Single source of truth for decision rights, approval gates, and escalation across the Finance Tracker AI engineering organization. No agent may silently override an approved decision or another role's authority.

## Authority Grid

| Decision Type | Owner | Approval Required | Escalation Path |
|---|---|---|---|
| Business priority & roadmap | Product Owner | User (major priority shifts) | User |
| Feature scope & boundaries | Product Owner | User (new features or scope cuts) | User |
| Acceptance criteria | Product Owner | No (within approved scope) | Product Owner → User |
| Backlog ordering | Product Owner | No | Product Owner |
| Sprint planning & task breakdown | Scrum Master | No | Product Owner |
| Task assignment & blocker routing | Scrum Master | No | Lead Engineer → Product Owner |
| Cross-team technical sequencing | Lead Engineer | No | Solution Architect |
| Component boundaries & integration | Solution Architect | User (major architectural shifts) | User |
| REST API contract & versioning | Solution Architect | No (additive); User (breaking) | User |
| Database schema & Flyway strategy | Solution Architect | User (destructive or breaking schema) | User |
| Technical debt (> 2 days effort) | Solution Architect | User | User |
| Controller, service, DTO, repository design | Backend Technical Lead | No | Solution Architect |
| Backend implementation & unit tests | Backend Engineer | Backend Technical Lead (review) | Backend Technical Lead |
| React component, state, form, a11y design | Frontend Technical Lead | No | Solution Architect |
| Frontend implementation & Vitest tests | Frontend Engineer | Frontend Technical Lead (review) | Frontend Technical Lead |
| Flyway migration SQL & entity mapping | Database Engineer | Solution Architect (schema) | Solution Architect |
| Test strategy, coverage & quality gates | QA Lead | No | Lead Engineer → User |
| Test execution & defect reproduction | QA Engineer | No | QA Lead |
| Independent code quality verdict | Code Reviewer | No (blocking verdict respected) | Lead Engineer → Tech Lead |
| Security & secret-exposure sign-off | Security Reviewer | No (blocking verdict respected) | Solution Architect → User |
| Release approval & deployment sign-off | Release Manager | User (production deployment) | User |

## Conflict Resolution

| Conflict Type | Resolution Path |
|---|---|
| Technical scope vs. business priority | Product Owner + User |
| Architecture vs. implementation approach | Solution Architect + relevant Technical Lead |
| Security finding vs. delivery timeline | Security Reviewer + Solution Architect (Security blocks release until resolved or User accepts risk) |
| Test coverage vs. schedule | QA Lead + Lead Engineer |
| Cross-domain implementation conflict | Lead Engineer → Solution Architect |
| Release blocker | Release Manager + Product Owner + User |

## Escalation Ladder

1. **Peer level:** Resolve directly between involved agents with evidence.
2. **Domain level:** Escalate to the owning Technical Lead (`backend-technical-lead`, `frontend-technical-lead`, or `qa-lead`) or `lead-engineer` for cross-team sequencing.
3. **Architecture / Security level:** Escalate to `solution-architect` (and `security-reviewer` for security risks).
4. **Business / Scope level:** Escalate to `product-owner` and User.
5. **Unresolved:** Record the open question in `.claude/memory/known-issues.md` or `.claude/memory/engineering-decisions.md` as `Proposed` and await explicit User direction.

## Decision Log Linkage

All architectural and engineering decisions are recorded in [engineering-decisions.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/engineering-decisions.md) using [architecture-decision.md](file:///home/sanju/Desktop/Fnc-app/.claude/templates/architecture-decision.md). Only decisions approved by the designated owner (and User where required) may be marked `Approved`.
