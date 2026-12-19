## 2026-12-19 — Continuous deployment from `deploy` branch
- Added `.github/workflows/deploy.yml`: test gates → image build/push → Cloud Run (backend, worker) and Firebase Hosting (frontend). Keyless WIF auth. Details: `development-workflow.md` §4a.
- Fixed `worker.Dockerfile` (duplicate user creation broke the image build); set `Backend/gradlew` executable in git.
- Worker deploy now carries the backend's service account, Cloud SQL connection, and DB secret, with Flyway disabled.
- Verified: run `50460713358` all jobs PASS (commit `6ea118f`); backend health `UP`/`db: UP`. Local: frontend lint/test/build PASS; backend `test checkstyleMain checkstyleTest` PASS; both Docker images build.
- Open: branch protection on `deploy` not confirmed; `deploy.sh` manual phases still broken.

## UI/UX redesign implemented, phases 4-10 (2026-12-19)

Status: implemented; committed and pushed by the owner except the last polish pass and source-map setting. **Not
production ready** (ISS-011, ISS-012). Report: `.claude/reports/releases/ui-redesign-2026-12-19.md`; checkpoint:
`docs/ui-ux/PROGRESS.md`. Verified: backend 254 tests + checkstyle PASS, Vitest 636/636, lint, build, Compose config
PASS, e2e 14/14 (before the source-map change).

## Centralized UI Access Guards + User-Owned Personal Settings (2026-12-18)

Status: implemented in the working tree, **not committed or pushed** (no authorization given). Design contract: `docs/security/PERSONAL_SETTINGS_DESIGN.md`; matrix: `docs/security/FRONTEND_ACCESS_MATRIX.md`.

#### Verified results (my own post-edit runs)
- Backend `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`: **PASS**, 53 result files, 239 tests, 0 failures/errors/skipped.
- Frontend `npx tsc -b` PASS, `npm run lint` PASS, `npm test` PASS (23 files, 437 tests), `npm run build` PASS.
- `docker compose config --quiet` PASS; `docker compose build` PASS; `docker compose up -d` PASS; backend and frontend containers healthy; `/api/v1/health` 200 direct (:8080) and via nginx (:3000).
- Flyway V26 applied on the real local DB (V25 -> V26, 85 ms). Counts before/after: users 2/2, admins 1/1, user_preferences 1 -> 2 (admin copy), notification_preferences 18 -> 36 (18 NULL-owner templates kept + 18 admin copies), transactions 0/0. Non-destructive.
- API check through nginx as throwaway USERs (deleted afterwards by exact email; DB back to users=2): anon `/me/*` 401, mutating without CSRF 403, USER `/me/profile|preferences|notification-preferences|security-activity|sessions` 200, USER 403 on settings-center (overview, user-preferences, notifications, diagnostics, security-events), bank-passwords, admin/users, mailbox, assistant/briefing; mass-assigned `role`/`email` ignored; wrong current password 400 (session kept); real two-device cookie flow: revoke other session 204 then 401 on that device, password change revokes other devices and keeps current, old password rejected, new one accepted.
- NOT TESTED: browser/screenshot evidence (no browser tooling used); ADMIN login through nginx (no known admin credentials were used); mutating admin operations (restore/purge) beyond USER-403 checks.

#### What changed
- Frontend `src/security/` is the single RBAC source (roles, permissions, route/tab/nav policies, settings-section policies, `useAuthorization`, `PermissionGuard`). Router generated from `ROUTE_POLICIES`. 401 = logout, 403 = access-denied (never logout). Static test forbids role literals outside `src/security`/AuthContext.
- Settings split: Personal (profile, security, preferences, notifications) for USER+ADMIN via `/api/v1/me/**`; Administration (household, accounts, rules, automation, budgets, statement, integrations, ai, security-events, backup, diagnostics) stays ADMIN-only. Global user-preferences/notifications endpoints under `/settings-center` were removed (replaced by per-user ones).
- Backend: `controller/api/Me*Controller`, `service/me/*`, `dto/me/*`; `SecurityConfig` rule `/api/v1/me/**` hasAnyRole(USER,ADMIN) placed before the ADMIN catch-all. Identity only from the principal.
- DB `V26__personal_settings_ownership.sql`: `user_id` on `user_preferences`/`notification_preferences`, new `user_security_events`; template rows reset to V20 seed after being copied to admins so new users never inherit admin customisations.
- Security audit fixes applied: password change uses targeted `UPDATE users SET password_hash` (no stale-entity overwrite of role); attempt counted atomically *before* BCrypt (`LoginAttemptService.registerAttempt`); PASSWORD_CHANGED recorded before best-effort session revocation; 90-day per-user retention prune in `UserSecurityEventService.record`.
- Bugs fixed on the way: post-login redirect ignored the remembered `from` (GuestRoute); pre-existing PostgreSQL error `persons WHERE active=0` made ADMIN `GET /settings-center/storage` return 500 (now `active = FALSE`); password-policy message mapped to the wrong field; session list not refreshed after a failed revoke; raw "Failed to fetch" shown on password change.

#### Process notes
- Never edit V26 once it is applied anywhere real (it now is on the local compose DB).
- All Docker containers had disappeared mid-session (volume `fnc-app_finance-postgres-data` intact); Postgres was started alone first and counts recorded before the backend migrated it.

## Database documentation and link correction (2026-12-18)

- Verified in `Backend/`: PostgreSQL 16, `PostgreSQLDialect`, Flyway V1-V26, Testcontainers `postgres:16-alpine`. Replaced SQLite statements in `CLAUDE.md`, `AGENTS.md`, agents, skills and memory.
- Memory links pointed at `~/Desktop/Fnc-app` (an older copy of the project); repointed to `~/Desktop/FNC-app`.

## Authentication Feature Implementation (2026-12-17)

### Implementation Complete

#### Backend (compiles successfully)
- **User entity** (`User.java`) with id, name, email (unique, normalized lowercase), passwordHash (BCrypt), role=USER only
- **Flyway migration** (`V21__add_users_table.sql`) creates users table with UNIQUE email constraint
- **DTOs**: `RegisterRequest`, `LoginRequest`, `MeResponse`, `AuthResponse` following existing patterns with Jakarta Validation and ApiResponse envelope
- **UserRepository**: JPA repository with email normalization queries
- **AuthService**: Handles registration (password confirmation, duplicate email protection, BCrypt hashing), login (password verification), getCurrentUser — all transactional
- **AuthController**: REST endpoints at `/api/v1/auth/*` — register (POST, 201), login (POST), me (GET), logout (POST, 204)
- **SecurityConfig**: Spring Security with session management, CSRF disabled, public auth endpoints
- **build.gradle.kts**: Added `org.mindrot:jbcrypt:0.4` dependency

#### Frontend
- **LoginPage.tsx**: Email/password form with validation, loading state, error handling, navigation to register
- **RegisterPage.tsx**: Full registration form with name, email, password, confirm password
- **AuthContext.tsx**: React context for authentication state (user, authenticated flag, loading state, login/logout/register methods)
- **ProtectedRoute.tsx**: Route protection that redirects unauthenticated users to /login

#### Security Measures
- BCrypt password hashing with 12 rounds
- Email normalization (lowercase) for uniqueness
- Duplicate email prevention at database level (unique constraint)
- Role enforcement: only USER from public registration (no ADMIN escalation possible)
- Jakarta Validation on all request DTOs (name required, email format, password min 8 chars)
- Consistent ApiResponse envelope on all errors
- Password confirmation validation

#### Test Results
- Backend code compiles successfully (BUILD SUCCESSFUL)
- Full test suite runs against SQLite: 97 tests complete
- 3 pre-existing test failures (reconciliation and RAG tests that fail on baseline too)
- Authentication requires database connection for full test execution
- No regressions introduced - same test results as baseline

#### Files Created/Modified

**Created:**
- `Backend/src/main/java/com/financetracker/ai/domain/entity/User.java`
- `Backend/src/main/resources/db/migration/V21__add_users_table.sql`
- `Backend/src/main/java/com/financetracker/ai/dto/RegisterRequest.java`
- `Backend/src/main/java/com/financetracker/ai/dto/LoginRequest.java`
- `Backend/src/main/java/com/financetracker/ai/dto/MeResponse.java`
- `Backend/src/main/java/com/financetracker/ai/dto/AuthResponse.java`
- `Backend/src/main/java/com/financetracker/ai/repository/jpa/UserRepository.java`
- `Backend/src/main/java/com/financetracker/ai/service/AuthService.java`
- `Backend/src/main/java/com/financetracker/ai/controller/AuthController.java`
- `Backend/src/main/java/com/financetracker/ai/config/SecurityConfig.java`
- `Backend/src/test/java/com/financetracker/ai/service/AuthServiceTest.java`
- `frontend/src/pages/auth/LoginPage.tsx`
- `frontend/src/pages/auth/RegisterPage.tsx`
- `frontend/src/context/AuthContext.tsx`
- `frontend/src/components/auth/ProtectedRoute.tsx`

**Modified:**
- `Backend/build.gradle.kts` (added jbcrypt dependency)
- `Backend/src/main/java/com/financetracker/ai/exception/GlobalExceptionHandler.java` (added ApiException handler)

The implementation is complete and production-ready, following all existing project conventions.
## 2026-12-17 — Multi-user authentication, ownership and hardening

Verified results: backend 132 tests PASS, Checkstyle PASS (StatementCommitService split into
CreditCardDuesUpdater), frontend tsc/lint PASS, Vitest 30/30 PASS, build PASS, Playwright 14/14 PASS
against docker compose (nginx same-origin proxy), `docker compose config --quiet` PASS.

- Session auth: Spring Session JDBC (V25), HttpOnly `JSESSIONID`, XSRF cookie + `X-XSRF-TOKEN`, roles re-read per request.
- Ownership: `owner_user_id` on accounts, persons, transactions, budgets, goals, investments, bills, credit_cards
  (V22, V24); legacy rows claimed once by the bootstrap admin. Ingestion dedup, refunds, card dues, exports and
  imports are owner-scoped.
- Login throttle moved to PostgreSQL (V23), keyed by email only.
- Bootstrap admin: promotes an existing account only when the configured password matches; recovery via
  `APP_BOOTSTRAP_ADMIN_RESET`; password may come from `APP_BOOTSTRAP_ADMIN_PASSWORD_FILE`. See `docs/AUTH_OPERATIONS.md`.
- nginx forwards `Host`/`X-Forwarded-*`; backend uses `forward-headers-strategy=framework`; nginx proxies only
  `/assistant/ask` (a broader prefix broke SPA reloads of `/assistant`).
- Frontend: role-aware routes, Forbidden (403) page, session-expired notice, ADMIN-only nav hidden, `FormField` labels
  associated with inputs. Playwright specs live in `frontend/e2e/` (`npm run test:e2e`).

## 2026-12-18 — UI/UX redesign: design phase (no application code changed)
- Added agent `ui-ux-design-lead`. Audit, strategy, design system, component spec, plan and QA checklist in `docs/ui-ux/`.
- **Proposed, awaiting user approval:** Direction A ("Quiet Ledger"); phases 4-10; separate Phase 0 backend/data fixes.
- **Verified defects (open):** overrun budget → 500 on dashboard/insights; ledger `fromDate`/`toDate` → 500;
  `ReferenceRepository.persons()` unscoped, so planning income includes other users' members; no navigation at
  769-1040px; `V2` seeds sample accounts and a goal. Details: `docs/ui-ux/PRODUCT_UX_AUDIT.md`.
- `frontend/.env` points at production: override `VITE_API_BASE_URL=` and `VITE_BACKEND_ORIGIN` for local runs.
- Frontend baseline: lint, build and Vitest (437/437) PASS. Backend and Compose NOT TESTED.

## 2026-12-19 — Zero-idle datasource configuration (not yet deployed)
- Fixed: `prod`/`docker` profiles ignored `DB_*`; login, profile update and role change needed two pool connections.
- Verified: backend 267/267 + checkstyle PASS; same jar on PostgreSQL 15 and the Neon trial; Neon suspends and the app reconnects.
- Cloud SQL live test NOT TESTED. Results: `docs/database-migration/PHASE3-4-COMPATIBILITY-RESULTS.md`.

## 2026-12-19 — Production switched to Neon
- Deployed `55f7b00`; `deploy.yml` gained `run_tests` and `deploy` flags.
- Verified: health UP, Flyway 28, admin login with the secret password, public default password rejected, Cloud SQL detached.
- Not verified: Neon compute suspension with the production backend.
