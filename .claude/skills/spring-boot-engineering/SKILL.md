---
name: spring-boot-engineering
description: Engineering guidelines for the Java 17, Spring Boot 3.4.4, Spring AI 1.0.0, JPA/JdbcTemplate backend, exception handling, DTO validation, and Checkstyle compliance.
---

# Spring Boot Engineering

Use this skill when writing, refactoring, or debugging backend Java code in the Finance Tracker AI repository.

## Engineering Rules & Conventions

1. **Stack & Tooling**:
   - Java 17 compatibility (`sourceCompatibility = JavaVersion.VERSION_17`).
   - Spring Boot 3.4.4 with Spring AI 1.0.0 (Ollama starter) and Flyway.
   - Checkstyle (`checkstyle.xml`: 300-line max file length, `UnusedImportsCheck`, `AvoidStarImportCheck`).

2. **Architecture Layers**:
   - **Controllers**: `@RestController` for `/api/v1` JSON endpoints, `@Controller` for legacy Thymeleaf SSR. No business logic in controllers.
   - **Services**: `@Service` with `@Transactional` / `@Transactional(readOnly = true)`. Owns business rules, cross-reference validation (e.g., rejecting unknown `categoryId`, `personId`, `accountId`), and exception throwing.
   - **Repositories**: Dual layer. Typed Spring Data JPA repositories in `repository/jpa/` (Hibernate community `SQLiteDialect`, `spring.jpa.hibernate.ddl-auto=validate`) and legacy `JdbcTemplate` repositories in `repository/` for dynamic search and import pipelines.

3. **Financial Precision**:
   - All money calculations must use `BigDecimal` and `RoundingMode.HALF_UP` through `FinanceEngine`. The AI model never computes totals.

4. **DTOs and Validation**:
   - Write-path requests must be Java `record`s decorated with Jakarta Validation annotations (`@NotNull`, `@NotBlank`, `@DecimalMin`, `@Size`, etc.).
   - Entities never leave the service layer; use `DtoMapper` to convert entities to response DTOs.

5. **Error Handling**:
   - Throw `IllegalArgumentException` (handled as HTTP 400) or `IllegalStateException` (HTTP 422).
   - `GlobalExceptionHandler` ensures clean JSON error contracts without exposing stack traces.

6. **Validation & Build**:
   - Run `./gradlew clean build` after Java changes to verify compilation, Checkstyle, and tests.
