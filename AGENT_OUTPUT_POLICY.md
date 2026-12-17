# Agent Output Management Policy

## 1. Response Limits

Every agent must produce concise responses.

- Architect: maximum 3,000 tokens.
- Backend developer: maximum 5,000 tokens.
- Frontend developer: maximum 5,000 tokens.
- QA: maximum 2,000 tokens.
- Code reviewer: maximum 2,500 tokens.
- Orchestrator: maximum 4,000 tokens.

These are workflow targets, not hard API limits.

## 2. Code Management

- Never return entire source files unless explicitly requested.
- Modify files directly in the repository.
- Return file paths and concise change descriptions.
- Avoid repeating unchanged code.
- Never copy complete logs into agent responses.

## 3. Agent Communication

Every agent must report:

1. Task completed.
2. Files changed.
3. Tests executed.
4. Test results.
5. Outstanding issues.
6. Dependencies or blockers.

## 4. Orchestration

- Delegate independent tasks in parallel.
- Avoid multiple agents editing the same files.
- Collect summarized reports.
- Persist detailed findings in project documentation.
- Break large tasks into smaller execution batches.
- Never pass complete agent histories to another agent.
- Resume unfinished tasks using saved progress.

## 5. Failure Handling

If output becomes too large:
- Stop generating additional explanations.
- Save current progress.
- Return a continuation marker.
- Resume from the last completed task.

Never sacrifice implementation correctness to reduce response length.