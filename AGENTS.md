# AGENT DIRECTIVES & IMPLEMENTATION RULES

1. **Stack Constraints:**
   - Java 17 (runtime available), Spring Boot 3.4.4, Gradle, Thymeleaf, SQLite, Spring AI (Ollama).
   - NEVER introduce Node.js, React, Vue, Angular, Flutter, or microservices.
2. **Deterministic Finance:**
   - Always use `java.math.BigDecimal` for currency math.
   - Do NOT allow the AI model to compute balances, totals, or perform arithmetic.
3. **Database Rules:**
   - SQLite is the single source of truth.
   - Schema modifications MUST be executed through Flyway migration scripts.
4. **Static Analysis:**
   - Checkstyle (`checkstyle.xml`, max 1000 warnings) and JaCoCo run as part of `./gradlew test`.
   - Build must pass `./gradlew clean test` with all 36 tests passing.
5. **Execution Protocol:**
   - Always run `./gradlew clean build` after creating or modifying Java classes.
   - Do not consider a task finished unless `./gradlew bootRun` starts cleanly.
6. **Code Quality:**
   - Entities use `@MappedSuperclass` (`BaseEntity`) for shared `id`, `createdAt`, `updatedAt`, `@PrePersist`/`@PreUpdate`.
   - Services use `@Slf4j` from Lombok.
   - DTOs have Jakarta Validation annotations on all write paths.
   - Unused imports are removed to satisfy Checkstyle.
