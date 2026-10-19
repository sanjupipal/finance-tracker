# Multi-Agent Engineering Organization

This directory contains the configuration and documentation for the Finance Tracker AI multi-agent engineering organization.

## Directory Structure

```
.clauade/
├── README.md                      # This file
├── settings.local.json            # Claude Code permissions
├── DECISION_MATRIX.md             # Authority grid
├── DEFINITION_OF_READY.md         # Backlog readiness criteria
├── DEFINITION_OF_DONE.md          # Completion criteria
├── agents/                        # Agent definitions
│   ├── product-owner.md
│   ├── scrum-master.md
│   ├── solution-architect.md
│   ├── backend-technical-lead.md
│   ├── frontend-technical-lead.md
│   ├── qa-lead.md
│   ├── release-manager.md
│   ├── developer.md
│   ├── security-reviewer.md
│   ├── lead-engineer.md
│   └── [existing specialists...]
├── skills/                        # Workflow skills (existing)
│   ├── fullstack-feature/
│   ├── spring-boot-engineering/
│   ├── react-ui-engineering/
│   ├── sqlite-flyway-dba/
│   ├── test-and-debug/
│   ├── security-and-code-review/
│   ├── finance-domain-rules/
│   └── build-deploy-validator/
└── TEMPLATES/                     # Project management templates
    ├── backlog-item.md
    ├── sprint-management.md
    └── architecture-decision.md
```

## Agents

### Product & Project Management

| Agent | Purpose |
|-------|---------|
| `product-owner` | Business value, backlog items, acceptance criteria |
| `scrum-master` | Sprint planning, progress tracking, blockers |
| `solution-architect` | System architecture, ADRs, design decisions |

### Technical Leadership

| Agent | Purpose |
|-------|---------|
| `backend-technical-lead` | Spring Boot, REST API standards, backend quality |
| `frontend-technical-lead` | React, component patterns, frontend quality |
| `qa-lead` | Test strategy, coverage requirements, quality gates |
| `release-manager` | Release readiness, deployment, release notes |

### Development & Review

| Agent | Purpose |
|-------|---------|
| `developer` | Implementation tasks, code changes |
| `security-reviewer` | Security assessment, vulnerability review |
| `lead-engineer` | Orchestration, task coordination |

## Decision Rights

### Product & Project Decisions
- **Product Owner**: Business priority, scope, acceptance criteria
- **Scrum Master**: Sprint planning, task assignment, progress tracking

### Technical Decisions
- **Solution Architect**: System architecture, API design, database schema
- **Backend Technical Lead**: Spring Boot patterns, service layer
- **Frontend Technical Lead**: React patterns, component structure

### Quality Decisions
- **QA Lead**: Test strategy, coverage requirements, quality gates
- **Release Manager**: Release approval, deployment authorization

### Security Decisions
- **Security Reviewer**: Security assessment, vulnerability findings

## Engineering Governance

### Definition of Ready (DoR)
A backlog item is "Ready" when it has:
- Clear business objective
- Acceptance criteria
- Identified dependencies
- Technical approach documented
- Known risks and approvals
- Testable completion conditions

### Definition of Done (DoD)
A task is "Done" when:
- Acceptance criteria satisfied
- Code follows architecture and conventions
- Automated tests pass
- API/DB changes reviewed
- Security checks complete
- No blocking review findings
- Documentation updated
- Build and regression passed

## Delivery Workflow

```
1. User submits idea
   ↓
2. Product Owner clarifies & creates backlog item
   ↓
3. User approves scope and priority
   ↓
4. Scrum Master proposes sprint plan
   ↓
5. Solution Architect reviews design, creates ADR
   ↓
6. Tech Leads assign implementation tasks
   ↓
7. Developer agents implement (parallel safe tasks)
   ↓
8. Independent reviews (QA, Security, Architecture)
   ↓
9. Release Manager verifies DoD compliance
   ↓
10. Deployment with approval
   ↓
11. Retrospective & action items recorded
```

## Usage

### Creating a Backlog Item
1. Use Product Owner agent
2. Document in `docs/backlog/`
3. Ensure DoR is met

### Sprint Planning
1. Use Scrum Master agent
2. Review backlog items
3. Create sprint board in `docs/sprints/`

### Implementation
1. Use Developer agent
2. Assign specific tasks
3. Follow DoD before marking complete

### Code Review
1. Use relevant Technical Lead
2. Use Security Reviewer for security changes
3. Use QA Lead for test coverage

### Release
1. Use Release Manager
2. Verify DoD checklist
3. Approve deployment

## Templates

| Template | Purpose |
|----------|---------|
| Backlog Item | User stories with acceptance criteria |
| Sprint Board | Task tracking during sprint |
| ADR | Architecture Decision Records |

## Limitations

- Agents are invoked per-session and do not retain state
- Project management artifacts must be version-controlled
- Some complex decisions require human approval
- No automatic production deployment (requires authorization)

## Configuration

### Claude Code
```json
{
  "permissions": {
    "allow": ["Agent"]
  }
}
```

### OmniRoute
Ensure OmniRoute gateway is configured with appropriate API keys.

## Support

For questions about:
- Product/Project: `product-owner` or `scrum-master`
- Architecture: `solution-architect`
- Backend: `backend-technical-lead`
- Frontend: `frontend-technical-lead`
- Quality: `qa-lead` or `qa-engineer`
- Release: `release-manager`
- Implementation: `developer`
- Security: `security-reviewer`
- Coordination: `lead-engineer`