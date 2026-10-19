---
name: fullstack-feature
description: Guide for end-to-end fullstack feature development across the Java backend (Spring Boot 3.4.4, JPA/JdbcTemplate, DTO validation) and React 19 frontend (TanStack Query, Zod, React Hook Form) in Finance Tracker AI.
---

# Fullstack Feature Development

Use this skill when implementing a new end-to-end feature across both the Java backend and React frontend in the Finance Tracker AI codebase.

## Workflow Steps

1. **Contract & Reference Inspection**:
   - Read `README.md` and `AGENTS.md` to understand existing patterns, API inventories, and architectural constraints.
   - Inspect the closest existing feature (e.g., `Goal` or `Investment`) to follow exact naming, directory structure, and design patterns.

2. **Database & Flyway Migration**:
   - If schema changes are required, create a new versioned Flyway migration in `src/main/resources/db/migration/V<next>__<description>.sql`.
   - Never edit an applied migration. Ensure JPA entities match the schema exactly (`ddl-auto=validate`).

3. **Backend Implementation**:
   - **Entity**: Create or update JPA entities under `com.financetracker.ai.domain.entity` (note: only `Person`, `Account`, and `Transaction` extend `BaseEntity`; others declare their own `@Id`).
   - **Repository**: Add `JpaRepository` interfaces under `repository/jpa/` or custom `JdbcTemplate` queries under `repository/`.
   - **DTO & Mapping**: Create request `record` DTOs in `dto/` with Jakarta Validation annotations (`@NotNull`, `@DecimalMin`, `@NotBlank`, etc.). Add response DTOs and mapping logic in `DtoMapper`.
   - **Service**: Implement business logic in `service/` with `@Service`, `@Transactional`, and `@Slf4j`. Validate all cross-references against existing data. Use `BigDecimal` and `RoundingMode.HALF_UP` for all financial calculations.
   - **API Controller**: Expose JSON endpoints under `/api/v1` in `ApiController` (`@RestController`). No business logic in controllers.

4. **Frontend Implementation**:
   - **Types**: Define TypeScript interfaces in `frontend/src/types/domain.ts` mirroring backend response DTOs.
   - **API Service**: Add typed API methods in `frontend/src/services/api/<feature>.ts` calling the centralized HTTP client (`frontend/src/services/http/client.ts`) against `/api/v1` endpoints. Do not use raw `fetch()`.
   - **Feature Page**: Build the React page under `frontend/src/features/<feature>/` using TanStack Query (`useQuery`/`useMutation`), React Hook Form + Zod validation, and shared UI components (`Card`, `Button`, `LoadingState`, `ErrorState`, `EmptyState`, `Toast`, `ConfirmDialog`).
   - **Routing & Navigation**: Add the route in `frontend/src/app/router.tsx` (nested under `<AppShell/>`) and navigation link in `components/layout/Navigation.tsx`.

5. **Verification & Testing**:
   - Run backend tests and build: `./gradlew clean build` (note pre-existing `DashboardServiceTest` test-infrastructure failures if applicable).
   - Run frontend tests, linting, and build: `cd frontend && npm run lint && npm test && npm run build`.
   - Verify Docker build and compose configuration: `docker compose config`.
   - Update `README.md` API inventory and architectural notes if contracts change.
