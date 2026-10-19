# Sprint Management

## Sprint Board State

| Column | Description | Transition |
|--------|-------------|------------|
| Backlog | Prioritized items ready for planning | Sprint Planning |
| Sprint | Items committed to current sprint | None |
| In Progress | Actively being worked | Code Review |
| In Review | Code review in progress | Done |
| Done | Acceptance criteria met | Release |

## Sprint Board Template

```
## Sprint: <Sprint Number> - <Theme>

### Sprint Goals
1. [Primary goal]
2. [Secondary goal]
3. [Tertiary goal]

### Task Board

#### Backlog
| ID | Title | Priority | Owner |
|----|-------|----------|-------|
| BI-001 | Task description | High/Medium/Low | Agent |

#### Sprint
| ID | Title | Owner | Status |
|----|-------|-------|--------|
| T-001 | Implementation task | Agent | In Progress |
| T-002 | Test implementation | Agent | In Review |
| T-003 | Documentation | Agent | Done |

#### Blocked
| ID | Blocker | Impact | Escalation |
|----|---------|--------|------------|
| B-001 | Blocked task | Blocking | Product Owner |

### Velocity Tracking
| Sprint | Points | Completed | % |
|--------|--------|-----------|---|
| S001 | 15 | 15 | 100% |
| S002 | 20 | 18 | 90% |

### Retrospective Actions
| Action | Owner | Status |
|--------|-------|--------|
| Improve test coverage | QA Lead | In Progress |
```

## Sprint Planning Checklist

- [ ] Backlog grooming complete
- [ ] Acceptance criteria defined
- [ ] Dependencies identified
- [ ] Technical approach documented
- [ ] Team capacity confirmed
- [ ] Risk assessment complete
- [ ] Task breakdown complete

## Sprint Review Checklist

- [ ] All tasks marked Done or Blocked
- [ ] Acceptance criteria verified
- [ ] Demo prepared
- [ ] Retrospective scheduled

## Sprint Retrospective Template

```
## Retrospective: <Sprint Number>

### What Went Well
- [List of positives]

### What Could Improve
- [List of improvements]

### Action Items
| Action | Owner | Due |
|--------|-------|-----|
| [Action] | [Agent] | [Date] |

### Blocked Items
| Blocker | Resolution |
|---------|------------|
| [Blocker] | [Solution] |
```
