---
name: spring-boot-engineering
description: Use when writing, refactoring, or debugging Java 17 / Spring Boot 3.4.4 controllers, services, DTOs, repositories, or AI provider clients.
---

# Spring Boot Engineering

## Scope
Backend Java implementation under `src/main/java/com/financetracker/ai/` and tests under `src/test/java/`.

## Prerequisites & Required References
- Read [MEMORY.md](file:///home/sanju/Desktop/FNC-app/.claude/MEMORY.md) and [architecture.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/architecture.md).
- Inspect `build.gradle.kts`, `checkstyle.xml`, and the closest existing controller/service/repository before editing.

## Workflow
1. Inspect the target feature end-to-end (`Controller → Service → Repository → Entity/SQL`).
2. Confirm schema alignment in `src/main/resources/db/migration/` (coordinate with `database-engineer` if a new `V<n>` migration is required).
3. Define or update validated Java `record` DTOs in `dto/` and explicit mappings in `DtoMapper`.
4. Implement business logic in `@Service` (`@Transactional` / `@Transactional(readOnly = true)`) with `@Slf4j` and closed-world ID validation.
5. Expose JSON endpoints under `/api/v1` in `ApiController` (or domain API controllers) with zero business logic in controllers.
6. Add JUnit 5 / `@DataJpaTest` / Mockito tests and verify Checkstyle compliance.

## Implementation Standards
- **Language & Build:** Java 17 (`VERSION_17`), Spring Boot 3.4.4, Gradle 8.14.5 (`JdbcRepositoriesAutoConfiguration` excluded; JPA + `JdbcTemplate` active).
- **Financial Math:** `BigDecimal` + `RoundingMode.HALF_UP` only (`FinanceEngine` and services).
- **Error Mapping:** `GlobalExceptionHandler` maps `MethodArgumentNotValidException` → 400, `IllegalArgumentException` → 400, `IllegalStateException` → 422 without stack traces.
- **LLM Integration:** `AssistantLlm` supports `openrouter` (default), `opencode` (`tools-enabled: false`), and `none` (Spring AI / Ollama is not used).
- **Checkstyle (`checkstyle.xml`):** Max 300 lines per file, no unused imports, no star imports.

## Restrictions
- Never return JPA entities from new/modified endpoints (note legacy debt `ISS-004` in `CreditCardController`/`MailboxController`).
- Never modify applied Flyway migrations or hardcode credentials in config/code (`ISS-002`).

## Verification Commands
```bash
./gradlew clean test --offline --no-daemon
./gradlew clean build   # when network or full Checkstyle cache is available
```

## Failure Handling
If compilation, `@DataJpaTest` schema validation, or Checkstyle fails, inspect the exact Gradle/Hibernate error, fix the entity/DTO/line-length issue without relaxing `ddl-auto=validate`, and re-run tests.

## Expected Deliverables
Changed Java/test files, exact Gradle test & Checkstyle status (`PASS`/`FAIL`/`BLOCKED`), and notes on any API/DTO impacts.
