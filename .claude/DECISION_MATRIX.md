# Decision Matrix

This document defines decision rights for the Finance Tracker AI engineering organization.

## Authority Grid

| Decision Type | Owner | Approval Required | Escalation Path |
|---------------|-------|-------------------|-----------------|
| Business priority | Product Owner | User (major shifts) | User |
| Scope definition | Product Owner | User (new features) | User |
| Acceptance criteria | Product Owner | No | Product Owner |
| Backlog ordering | Product Owner | No | Product Owner |
| Sprint planning | Scrum Master | No | Product Owner |
| Task assignment | Scrum Master | No | Scrum Master |
| Component boundaries | Solution Architect | User (major) | User |
| API design | Solution Architect | No | Solution Architect |
| Database schema | Solution Architect | User (breaking) | User |
| Migration strategy | Solution Architect | No | Solution Architect |
| Technical debt | Solution Architect | Yes (>2 days) | User |
| Controller design | Backend Technical Lead | No | Backend Technical Lead |
| Service layer design | Backend Technical Lead | No | Backend Technical Lead |
| DTO validation | Backend Technical Lead | No | Backend Technical Lead |
| Exception handling | Backend Technical Lead | No | Backend Technical Lead |
| Repository patterns | Backend Technical Lead | No | Backend Technical Lead |
| Component structure | Frontend Technical Lead | No | Frontend Technical Lead |
| API integration pattern | Frontend Technical Lead | No | Frontend Technical Lead |
| State management | Frontend Technical Lead | No | Frontend Technical Lead |
| Form validation | Frontend Technical Lead | No | Frontend Technical Lead |
| Accessibility | Frontend Technical Lead | No | Frontend Technical Lead |
| Test strategy | QA Lead | No | QA Lead |
| Coverage requirements | QA Lead | No | QA Lead |
| Defect classification | QA Lead | No | QA Lead |
| Quality gate approval | QA Lead | No | QA Lead |
| Security review | Security Reviewer | No | Solution Architect |
| Release approval | Release Manager | No | Release Manager |
| Deployment authorization | Release Manager | No | Release Manager |

## Conflict Resolution

| Conflict Type | Resolution Path |
|---------------|-----------------|
| Technical vs Business priority | Product Owner + User |
| Architecture vs Implementation | Solution Architect + Tech Leads |
| Security vs Features | Security Reviewer + Solution Architect |
| Test coverage requirements | QA Lead + QA Engineer |
| Release blocker | Release Manager + Product Owner |

## Escalation Path

1. **Agent-level conflict**: Resolve between involved agents
2. **Team-level conflict**: Escalate to relevant Technical Lead
3. **Architectural conflict**: Escalate to Solution Architect
4. **Business conflict**: Escalate to Product Owner + User
5. **Unresolved**: Document and await user direction

## Decision Log

| Date | Decision | Owner | Status |
|------|----------|-------|--------|
| 2024-01-15 | API versioning strategy | Solution Architect | Approved |
| 2024-01-15 | Database migration approach | Solution Architect | Approved |
| 2024-01-15 | AI provider integration | Solution Architect | Approved |

## Notes

- No agent may silently override another role's decisions
- All decisions must be documented in the decision log
- Conflicts must be recorded and escalated before implementation proceeds
