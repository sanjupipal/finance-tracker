---
name: sqlite-flyway-dba
description: Guidelines for managing SQLite database schema, Flyway migrations (V1–V7+), JPA entity validation (`ddl-auto=validate`), and data integrity.
---

# SQLite & Flyway DBA

Use this skill when modifying database schema, adding tables/columns, writing Flyway migrations, or debugging persistence issues in Finance Tracker AI.

## Database & Migration Rules

1. **Single Source of Truth**:
   - SQLite is the persistent database (`jdbc:sqlite:finance-tracker-ai.db` locally, `/app/data/finance-tracker-ai.db` in Docker).
   - `spring.jpa.hibernate.ddl-auto=validate` is strictly enforced. Hibernate **never** creates or alters schema; startup fails if JPA entities do not match the database schema exactly.

2. **Flyway Migrations**:
   - All schema and seed changes must be added as a new versioned migration script: `src/main/resources/db/migration/V<next>__<description>.sql` (following existing `V1`–`V7` files).
   - **Never edit an already-applied migration** because Flyway validates checksums.

3. **Entity Design**:
   - Only `Person`, `Account`, and `Transaction` extend `BaseEntity` (`@MappedSuperclass` with `id`, `createdAt`, `updatedAt`).
   - Other entities (`Goal`, `Investment`, `MerchantRule`, `Category`, `ImportBatch`, `ChatConversation`, `ChatMessage`) declare their own `@Id` (often UUID strings or custom IDs). Follow the closest existing entity pattern.

4. **Verification & Testing**:
   - Test migrations against a clean database volume (`docker compose down -v`) and verify entity validation on startup.
   - Update README.md migration tables and schema notes whenever schema changes.
