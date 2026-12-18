---
name: sqlite-flyway-dba
description: Use when designing PostgreSQL tables/indexes, writing Flyway migrations, or validating JPA entities under ddl-auto=validate.
---

# PostgreSQL & Flyway DBA

The skill keeps its historical name; the database is PostgreSQL 16.

## Scope
Flyway SQL scripts in `Backend/src/main/resources/db/migration/` and JPA entity mappings in `Backend/src/main/java/com/financetracker/ai/domain/entity/`.

## Prerequisites & Required References
- Inspect the full existing migration directory `Backend/src/main/resources/db/migration/` (`V1` through `V26` as of 2026-12-18 — always check the directory dynamically for the latest `V<n>`).
- Read [known-issues.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/known-issues.md) (`ISS-003` regarding `application.yml` Flyway settings).

## Workflow
1. List `Backend/src/main/resources/db/migration/` to determine the highest existing `V<n>` version.
2. Create a new migration `V<next>__<short_description>.sql` using PostgreSQL DDL.
3. Update or add the corresponding JPA entity (`BaseEntity` for `Person`, `Account`, `Transaction`; standalone `@Id` for other entities).
4. Verify Hibernate `ddl-auto=validate` and Flyway execution via `@DataJpaTest` repository tests.

## Implementation Standards
- Use explicit primary keys (`VARCHAR(36)` / `VARCHAR(50)`), `NOT NULL`, foreign keys, `UNIQUE` constraints, and indexes where queried.
- Store monetary columns with `DECIMAL(15, 2)` (or `DECIMAL(12, 2)` as established in `V11__credit_cards.sql`) mapped to Java `BigDecimal`.
- Full-text search uses `tsvector` with a GIN index (`V15`). Avoid destructive table rebuilds without data preservation.

## Restrictions
- **Never edit or delete an already-applied Flyway migration** (`V1`–`V26`+).
- Never reset or delete a user's PostgreSQL data (e.g. the `finance-postgres-data` volume) as a debugging shortcut.
- Never relax `spring.jpa.hibernate.ddl-auto=validate`.

## Verification Commands
```bash
cd Backend && ./gradlew test --tests "com.financetracker.ai.repository.jpa.*" --offline --no-daemon
```

## Failure Handling
If Hibernate schema validation fails (`SchemaManagementException`), compare column names, types, and nullability between the JPA entity and the cumulative Flyway DDL and fix the entity or new migration before applying.

## Expected Deliverables
New `V<next>__*.sql` migration, aligned JPA entity, and passing repository slice test output.
