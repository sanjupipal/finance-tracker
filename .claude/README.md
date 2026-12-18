# Finance Tracker AI — `.claude` Configuration Guide

This directory houses the Claude Code AI engineering organization, reusable skills, governance standards, templates, audit reports, and persistent project memory for **Finance Tracker AI**.

## Directory Structure

```text
.claude/
├── CLAUDE.md                        # Claude Code multi-agent operating instructions
├── MEMORY.md                        # Central persistent project memory index
├── README.md                        # This directory overview
├── settings.local.json              # Local Claude Code permissions (preserved)
├── agents/                          # 14 specialized agent definitions (flat discovery)
│   ├── backend-engineer.md
│   ├── backend-technical-lead.md
│   ├── code-reviewer.md
│   ├── database-engineer.md
│   ├── frontend-engineer.md
│   ├── frontend-technical-lead.md
│   ├── lead-engineer.md
│   ├── product-owner.md
│   ├── qa-engineer.md
│   ├── qa-lead.md
│   ├── release-manager.md
│   ├── scrum-master.md
│   ├── security-reviewer.md
│   └── solution-architect.md
├── skills/                          # 8 reusable workflow skills (SKILL.md)
│   ├── build-deploy-validator/SKILL.md
│   ├── finance-domain-rules/SKILL.md
│   ├── fullstack-feature/SKILL.md
│   ├── react-ui-engineering/SKILL.md
│   ├── security-and-code-review/SKILL.md
│   ├── spring-boot-engineering/SKILL.md
│   ├── sqlite-flyway-dba/SKILL.md
│   └── test-and-debug/SKILL.md
├── memory/                          # Detailed verified project knowledge
│   ├── architecture.md
│   ├── changelog.md
│   ├── development-workflow.md
│   ├── engineering-decisions.md
│   ├── known-issues.md
│   └── tech-stack.md
├── governance/                      # Single-source-of-truth engineering policies
│   ├── DECISION_MATRIX.md
│   ├── DEFINITION_OF_DONE.md
│   └── DEFINITION_OF_READY.md
├── templates/                       # Structured engineering templates
│   ├── architecture-decision.md
│   ├── backlog-item.md
│   └── sprint-management.md
├── reports/                         # Audit, quality, security, and release evidence
│   ├── architecture/
│   ├── quality/
│   ├── releases/
│   └── security/
└── worktrees/                       # Git worktree metadata (managed by git)
```

## Quick Start for Fresh Sessions

1. Read root [CLAUDE.md](file:///home/sanju/Desktop/FNC-app/CLAUDE.md) and [MEMORY.md](file:///home/sanju/Desktop/FNC-app/.claude/MEMORY.md).
2. Load relevant `.claude/memory/*.md` documents for your task.
3. Follow [DECISION_MATRIX.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DECISION_MATRIX.md) and [DEFINITION_OF_DONE.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_DONE.md).
4. Invoke only the specialist agents and skills needed for the requested scope.
