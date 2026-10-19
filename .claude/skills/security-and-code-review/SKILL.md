---
name: security-and-code-review
description: Guidelines for security reviews, checking authentication assumptions, input validation, CORS headers, secrets handling, and injection risks.
---

# Security and Code Review

Use this skill when reviewing code changes for security vulnerabilities, architectural compliance, input validation, and defensive practices in Finance Tracker AI.

## Security Review Checklist

1. **Authentication & Authorization**:
   - Note that no authentication or Spring Security is implemented; all endpoints are open on local network / container boundary. Do not introduce unauthorized assumptions or fake JWT tokens unless requested.

2. **Input Validation & Sanitization**:
   - Ensure all write endpoints validate input using Jakarta Validation (`@Valid`, `@Validated`, `@NotNull`, `@NotBlank`, etc.).
   - Verify closed-world reference checks in services to prevent dangling foreign keys or invalid reference IDs.
   - Sanitize AI assistant model outputs against code injection or malicious prompt manipulation.

3. **Headers & CORS**:
   - Verify `SecurityHeadersFilter` headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, etc.).
   - Verify CORS configuration in `CorsConfig` (`app.cors.allowed-origins`).

4. **Secrets & Data Exposure**:
   - Ensure no API keys, tokens, or credentials are hardcoded in code, commit messages, or Docker configuration.
   - Verify that DTOs (not JPA entities) cross API boundaries, preventing accidental exposure of sensitive entity metadata.
