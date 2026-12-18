# Sprint Management Template

Use this template when `scrum-master` coordinates multi-task feature delivery or sprint execution.

```markdown
## Sprint: <Sprint ID> — <Theme>

### Sprint Goals
1. [Primary goal]
2. [Secondary goal]

### Task Board

| ID | Task | Owner Agent | Dependencies | Status |
|---|---|---|---|---|
| T-001 | Schema migration `V<n>` | `database-engineer` | None | To Do |
| T-002 | Backend service & API | `backend-engineer` | T-001 | To Do |
| T-003 | Frontend UI & query | `frontend-engineer` | T-002 (contract) | To Do |
| T-004 | Automated & regression tests | `qa-engineer` | T-002, T-003 | To Do |
| T-005 | Independent code & security review | `code-reviewer`, `security-reviewer` | T-004 | To Do |

### Blocked Items
| ID | Blocker | Impact | Escalated To |
|---|---|---|---|
| — | None | — | — |

### Sprint Review & DoD Verification
- [ ] All tasks `Done` or explicitly `Blocked`
- [ ] Acceptance criteria verified by `qa-lead`
- [ ] DoD satisfied ([DEFINITION_OF_DONE.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_DONE.md))
```
