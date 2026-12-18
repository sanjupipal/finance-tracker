# Backlog Item Template

Use this template when `product-owner` documents a feature or user story before work starts (see [DEFINITION_OF_READY.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_READY.md)).

```markdown
## Backlog Item: <BI-NNN> — <Title>

### Business Objective
[What problem are we solving and why?]

### User Story
As a [user role], I want [capability] so that [measurable benefit].

### Acceptance Criteria
1. [Testable condition 1]
2. [Testable condition 2]

### Scope & Boundaries
- **In scope:** [Items]
- **Out of scope:** [Items]

### Dependencies & Technical Impact
- **Database / Flyway:** [None or new V<n> migration]
- **Backend:** [Controllers, services, DTOs]
- **Frontend:** [Pages, API services, types]
- **External / AI:** [Providers, OAuth, mobile]

### Risk Assessment
[Financial precision, migration, security, or compatibility risks]

### Priority
[P1 | P2 | P3 | P4] — [Justification]

### DoR Checklist
- [ ] Clear business objective
- [ ] Testable acceptance criteria
- [ ] Dependencies and approvals identified
- [ ] Technical approach aligned with architecture
- [ ] Risks and invariants checked
- [ ] Verification plan defined

### Ownership
- Product Owner: `product-owner`
- Technical Lead: `<backend-technical-lead | frontend-technical-lead>`
- Implementation: `<backend-engineer | frontend-engineer | database-engineer>`
```
