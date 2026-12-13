---
name: security-and-code-review
description: Use when auditing code diffs or configurations for secrets exposure, Jakarta validation, SQL/prompt injection, CORS, headers, and architectural compliance.
---

# Security and Code Review

## Scope
Independent read-only review of Java backend, Flyway SQL, React frontend, Docker/Nginx configs, and `.claude/` artifacts.

## Prerequisites & Required References
- Read [known-issues.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/known-issues.md) (`ISS-002`, `ISS-003`, `ISS-004`) and [DECISION_MATRIX.md](file:///home/sanju/Desktop/Fnc-app/.claude/governance/DECISION_MATRIX.md).
- Inspect `CorsConfig.java`, `SecurityHeadersFilter.java`, `GlobalExceptionHandler.java`, `OAuthCallbackController.java`, and `application*.yml`.

## Workflow
1. Inspect git diff or target files across backend, frontend, SQL, and Docker.
2. Check **Secrets & PII**: ensure no API keys, OAuth client secrets, tokens, or private financial records are committed, logged, or copied into docs/memory (`ISS-002`).
3. Check **Validation & Persistence**: verify Jakarta Validation (`@Valid`, `@NotNull`, `@DecimalMin`, etc.) on write DTOs, closed-world reference checks, and parameterized SQL (zero string concatenation).
4. Check **Boundaries & Headers**: verify DTOs (not JPA entities) cross REST boundaries (`ISS-004`), `SecurityHeadersFilter` remains active, `CorsConfig` preserves `allowCredentials(false)`, and `GlobalExceptionHandler` suppresses stack traces.
5. Check **AI Safety**: verify `AssistantLlm` implementations (`OpenRouterApiClient`, `OpenCodeApiClient`) remain read-only (`tools-enabled: false`) and sanitize untrusted model output.
6. Check **Architecture & Maintainability**: verify thin controllers, no raw `fetch()` in React components, no duplication, and `checkstyle.xml` compliance.

## Restrictions
- Note that the app intentionally has **no authentication / Spring Security** on its local/container boundary — do not invent fake JWT checks unless requested.
- Never print secret values in review reports.

## Verification Commands
```bash
git diff --stat
cd frontend && npm run lint
```

## Failure Handling
Classify findings as `Critical`, `Medium`, or `Low` with exact `file:line` references; block merge/release on Critical or unresolved security issues.

## Expected Deliverables
Structured review verdict (`APPROVED` / `CHANGES_REQUESTED` / `REJECTED`) with prioritized findings and remediation steps.
