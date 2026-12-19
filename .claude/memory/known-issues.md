# Known Issues & Active Technical Debt

> Track verified bugs, configuration hazards, environment limits, and technical debt. Never include actual secret values here.

---

## ISS-001: Checkstyle Tasks Fail in Offline Gradle Mode *(Resolved 2026-12-11)*
- **Severity:** Low (environment / build tooling)
- **Affected component:** `build.gradle.kts` (`checkstyle` 10.12.5)
- **Status:** **Resolved** — Checkstyle plugin artifacts are now cached locally; `./gradlew checkstyleMain checkstyleTest --offline --no-daemon` passed on 2026-12-11.

---

## ISS-002: Hardcoded Fallback Credentials in Application & Compose Config *(Resolved 2026-12-11)*
- **Severity:** High (security)
- **Affected component:** `src/main/resources/application.yml`, `src/main/resources/application-docker.yml`, `docker-compose.yml`
- **Status:** **Resolved** — Hardcoded credential fallbacks replaced with empty defaults `""`; `APP_TOKEN_ENCRYPTION_KEY` (AES-256-GCM) and `APP_API_TOKEN` added via environment variables.

---

## ISS-003: Permissive / Destructive Flyway Flags in `application.yml` *(Resolved 2026-12-11)*
- **Severity:** High (data integrity)
- **Affected component:** `src/main/resources/application.yml` (`spring.flyway`)
- **Status:** **Resolved** — Set `validate-on-migrate: true`, `out-of-order: false`, `clean-on-validation-error: false`. Note: if running tests with `jdbc:sqlite::memory:?cache=shared`, ensure no stray `:memory:?cache=shared` file exists in the repo root before running (`rm -f ':memory:?cache=shared'`).

---

## ISS-004: JPA Entities Exposed Directly in Newer Controllers & Hardcoded OAuth Redirect *(Resolved 2026-12-11)*
- **Severity:** Medium (architecture / API boundary)
- **Affected component:** `CreditCardController.java`, `MailboxController.java`, `OAuthCallbackController.java`
- **Status:** **Resolved** — Replaced entity parameters/responses with record DTOs + `DtoMapper` (`CreditCardDto`, `SourceDocumentView`, `MailboxActionRequest`) and parameterized `app.frontend.base-url`.

---

## ISS-007: Live Runtime Integrations Unavailable in Sandbox Environment
- **Severity:** Medium (environment / verification limit)
- **Affected component:** Docker Engine (`/var/run/docker.sock`), Google OAuth / Gmail live API, live LLM provider latency, Android Gradle / iOS Xcode native builds.
- **Description:** Docker daemon is not running on the host in this session (`docker compose config --quiet` passed, `docker compose up` could not run); live Gmail OAuth and live LLM API calls require runtime credentials and network.
- **Status:** Open (external environment dependency)

---

## ISS-005: Deprecated `@MockBean` in `DashboardServiceTest`
- **Severity:** Low (maintainability)
- **Affected component:** `src/test/java/com/financetracker/ai/service/DashboardServiceTest.java`
- **Description:** Uses `org.springframework.boot.test.mock.mockito.MockBean`, which is deprecated for removal in Spring Boot 3.4 (emits compiler warning). Note: `DashboardServiceTest` itself **passes** (2/2 tests); older docs claiming it fails are obsolete.
- **Reproduction:** `./gradlew clean test --offline --no-daemon`
- **Status:** Open
- **Proposed resolution:** Replace `@MockBean` with `@MockitoBean` (`org.springframework.test.context.bean.override.mockito.MockitoBean`).
- **Verification evidence:** Compiler warning observed in `:compileTestJava` on 2026-12-11; tests pass 2/2.

---

## ISS-006: Stale Root Documentation (`README.md`, `AGENTS.md`) & Prunable Git Worktree
- **Severity:** Low (documentation / repo hygiene)
- **Affected component:** `README.md`, `AGENTS.md`, `.claude/worktrees/ios-capacitor-worktree`
- **Description:** `README.md` and `AGENTS.md` still reference Gradle 8.11.1, Spring AI/Ollama, `V1–V7`, `/budget` as a placeholder, and 2 failing tests. Additionally, `.claude/worktrees/ios-capacitor-worktree` is registered in `git worktree list` as `prunable` (empty directory).
- **Status:** Open (not modified during `.claude/` restructuring to keep changes scoped)
- **Proposed resolution:** Update `README.md` / `AGENTS.md` in a dedicated docs PR and run `git worktree prune` when ready.
- **Verification evidence:** Verified via `git worktree list` and source inspection on 2026-12-11.

## ISS-008: Remaining Multi-User Limitations *(Open, 2026-12-17)*
- Firebase Hosting forwards only a `__session` cookie to Cloud Run (per its documentation; not verified here). Default
  `JSESSIONID`/`XSRF-TOKEN` cookies may not survive; prefer serving the SPA from the nginx container. See `docs/AUTH_OPERATIONS.md`.
- ADMIN-only and not per-user scoped: mailbox/Gmail, statement import (staged imports have no owner), settings centre, chat,
  RAG, diagnostics. Google OAuth `state` is in memory. Registration reveals existing emails (409) and is not throttled.
- Sessions have an idle timeout only (30 min); no absolute lifetime.

## ISS-009: Personal Settings Follow-ups *(Open, 2026-12-18)*
- **Email is read-only** in Profile: there is no verification flow, so it cannot be changed (by design for now).
- **No browser/E2E coverage** of the settings UI or real `JSESSIONID` cookie flows in the automated suites (jsdom + MockMvc only); the cookie flow was verified manually through nginx with curl. `prefers-color-scheme` is not testable in jsdom.
- **Pre-existing, not fixed:** logout clears the cookie by the hardcoded name `JSESSIONID`; the chat conversation id stays in `localStorage` after logout; `/api/v1/mailbox/callback` vs the ADMIN rule needs a decision; `users.manage` permission has no UI.
- **Accepted trade-offs:** the password-change throttle is per user id, so someone holding a stolen session can lock that user's password changes for 15 minutes; the sessions list is unbounded; session id is not rotated after a password change.
- **Backend tests:** `@MockBean` deprecation in `DashboardServiceTest` remains (ISS-005).


## ISS-011: Default Admin Password in the Public Repository *(Open, Critical, 2026-12-19)*
- `application.yml` `app.bootstrap-admin` has a default email, a non-empty default password and `reset` defaulting to
  `true`; pushed to the public remote. Regresses ISS-002. Without `APP_BOOTSTRAP_ADMIN_*` overrides every start
  creates or resets an admin with it. Value deliberately not recorded here.
- 2026-12-19: production now overrides the password from Secret Manager; the defaults are still in the repository.
- Fix: override or disable on every deployment, rotate wherever used, then remove the defaults.

---

## ISS-012: Open Items After the UI Redesign *(Open, 2026-12-19)*
- Restore writes transactions only; unchecked account ids in `BillService` and `CreditCardService`; other items in
  `.claude/reports/releases/ui-redesign-2026-12-19.md`.

---

## ISS-010: Six Backend Tests Fail in the Full Suite *(Resolved 2026-12-18; 254/254 pass on 2026-12-19)*
- Cause: test properties picked up the default bootstrap admin, which claimed the fixtures.
- Original report: 239 tests, 6 failures (`DashboardServiceTest`, `ExportServiceTest`, `InvestmentGoalServiceTest`, `PageReadServicesTest` x2, `TransactionServiceTest`). Same six on two consecutive runs.
- The five classes run on their own: 20/20 pass. Likely (not proven) cause: state shared through the single Testcontainers database in `PostgreSQLTestSupport`.

## ISS-013: Small-Pool and Serverless Database Limits *(Open, 2026-12-19)*
- `StatementImportService.stageBytes` holds a connection across PDF parsing, OCR and AI fallback (pool max 3).
- `/api/v1/health` queries the database and the Sources screen polls every 30 s: both keep Neon awake.
- Expired `spring_session` rows are no longer bulk-deleted.
- Real Cloud SQL and Cloud Run-to-Neon runs of the new configuration are NOT TESTED.
