# Definition of Ready (DoR)

A feature, user story, or engineering task is **Ready** for implementation when it satisfies all criteria below.

## Checklist

1. **Clear Business Objective**
   - Problem statement and user outcome are unambiguous.
   - Scope and explicit non-goals are documented.
2. **Testable Acceptance Criteria**
   - Each criterion is verifiable via concrete test cases, API responses, or UI states.
3. **Dependencies & Impact Identified**
   - Affected layers (DB / Backend / Frontend / Mobile / Docker) and blockers are known.
   - Required approvals from [DECISION_MATRIX.md](file:///home/sanju/Desktop/Fnc-app/.claude/governance/DECISION_MATRIX.md) are identified.
4. **Technical Approach Defined**
   - Closest existing pattern in the codebase is identified.
   - Any architectural or schema change is reviewed by `solution-architect` and recorded (proposed or approved) in [engineering-decisions.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/engineering-decisions.md).
5. **Risks & Invariants Checked**
   - Financial invariants (`BigDecimal` + `RoundingMode.HALF_UP`, read-only AI) and Flyway immutability (`ddl-auto=validate`) are accounted for.
6. **Verification Plan**
   - Required test suites, linting, and manual verification steps are specified.

## Owner

**Product Owner** (`product-owner`) ensures DoR compliance before sprint commitment or engineering execution. For significant backlog items, record details using [backlog-item.md](file:///home/sanju/Desktop/Fnc-app/.claude/templates/backlog-item.md).
