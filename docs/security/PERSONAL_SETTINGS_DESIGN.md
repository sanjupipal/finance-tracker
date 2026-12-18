# Personal Settings vs Administrative Settings — Design Contract

Status: **design approved by architect; implementation in progress.** This file is the contract all
agents build against. If reality forces a change, update this file in the same change.

Builds on `FRONTEND_ACCESS_MATRIX.md` (central permission model). Backend authorization stays authoritative.

## 1. Audit of the current state (verified in code)

| Fact | Evidence |
|---|---|
| `user_preferences` is **one global row** (`id='DEFAULT'`), not per user; includes `display_name`, `email`, `avatar_url` | V20 migration, `UserPreference.java`, `SettingsPreferencesService.DEFAULT_ID` |
| `notification_preferences` is **global** (`alert_key UNIQUE`); 18 seeded alerts (11 `FINANCIAL`, 7 `SYSTEM`) | V20, `NotificationPreference.java` |
| Nothing but the settings UI reads either table (no alert engine) | grep of `src/` |
| All `/api/v1/settings-center/**` is ADMIN-only (default-deny rule) | `SecurityConfig` |
| `security_audit_events` has **no user id** (`actor_scope` defaults `HOUSEHOLD`), so no per-user security history exists | `SecurityAuditEvent.java` |
| No password-change endpoint exists | `AuthService`, `AuthController` |
| Sessions are in Spring Session JDBC (`principal_name` = user id) | V25, `AuthPrincipal.toString()` |
| Backend DB is PostgreSQL 16 (Flyway V1–V25 applied) | `docker-compose.yml`, `build.gradle.kts` |
| Profile identity already lives in `users` (`name`, `email`, `role`, `created_at`, `last_login_at`) | `User.java` |

Consequence: this is **not** just a permission change. Personal data must be given real ownership.

## 2. Split

**Personal Settings (USER + ADMIN, own data only):** Profile · Security (password, activity, sessions) ·
Preferences (appearance, regional, number/date format) · Notifications.

**Administration (ADMIN only, unchanged restrictions):** Household & members · Accounts/cards
settings · Merchant rules · Automation · Budgets & planning · Statement preferences · Integrations
(Gmail schedule, bank-password vault) · AI · RAG · System security events/retention · Backup &
restore · Diagnostics.

`/api/v1/settings-center/**` **stays ADMIN-only**. Personal operations move to a new `/api/v1/me/**`
namespace (USER + ADMIN). The old global endpoints `GET/PUT /settings-center/user-preferences`,
`POST …/user-preferences/reset`, `GET /settings-center/notifications`, `PATCH …/notifications/{key}`
are **removed** (they were global rows; keeping them would be a second, conflicting source of truth).

## 3. Backend API contract (`/api/v1/me/**`)

All endpoints: identity **only** from `CurrentUser.requireUserId()`; no `userId` anywhere in paths,
queries or bodies; request DTOs are `record`s with Jakarta validation; unknown JSON fields are
ignored (mass-assignment of `role`, `email`, `userId`, `id`, `passwordHash` must have no effect);
responses never contain `passwordHash`, tokens, or raw session ids; every response carries
`Cache-Control: no-store`. CSRF stays on for every mutating call. Responses use the existing
`ApiResponseAdvice` envelope. `SecurityConfig`: add `/api/v1/me/**` to the USER+ADMIN list.

| Method & path | Body → Result | Notes |
|---|---|---|
| `GET /me/profile` | → `ProfileDto{id,name,email,role,status,createdAt,lastLoginAt}` | `status` = `ACTIVE` (single state today) |
| `PATCH /me/profile` | `{name}` (1–100, trimmed, not blank) → `ProfileDto` | **Email is read-only.** Changing email needs a verification flow (no mail infrastructure for it) — explicitly not supported; do not add an unverified email setter |
| `GET /me/preferences` | → `PreferencesDto` | Lazily created from defaults on first read for the caller |
| `PATCH /me/preferences` | partial `PreferencesPatch` (all fields optional) → `PreferencesDto` | Invalid values → **400**, never silently clamped |
| `POST /me/preferences/reset` | → `PreferencesDto` | Resets the caller's own row only |
| `GET /me/notification-preferences` | → `[NotificationPreferenceDto]` | `FINANCIAL` for everyone; `SYSTEM` alerts only for ADMIN (they describe admin-only features) |
| `PATCH /me/notification-preferences/{alertKey}` | partial `{enabled,thresholdValue,frequency,inAppEnabled,emailEnabled,quietHoursStart,quietHoursEnd}` | Unknown/not-visible key → 404 |
| `POST /me/password/change` | `{currentPassword,newPassword,confirmPassword}` → 204 | See §3.1 |
| `GET /me/security-activity?limit=` | → `[{id,eventType,outcome,createdAt}]` newest first, `limit` default 50, max 100 | Own events only |
| `GET /me/sessions` | → `[{id,createdAt,lastAccessAt,expiresAt,current}]` | `id` is an **opaque** handle (hex SHA-256 prefix of the session id), never the cookie value |
| `DELETE /me/sessions/{id}` | → 204 | 404 if not the caller's; 400 if it is the current session (use logout) |

`PreferencesDto` fields (no `id`, no profile fields): `language, country, state, timezone, dateFormat,
timeFormat, firstDayOfWeek, defaultCurrency, currencyDisplayStyle, decimalPrecision,
indianNumberGrouping, financialYearStartMonth, monthlyReportingStartDay, defaultTxDateRange,
defaultDashboardPeriod, theme, layoutDensity, sidebarCollapsed, defaultLandingPage, chartStyle,
tableDensity, reducedMotion, highContrast, updatedAt`. Allowed values must cover everything the
current UI offers (`ProfilePreferencesSection.tsx`) and be validated server-side: `theme`
{light,dark,system}; `layoutDensity` {comfortable,compact}; `dateFormat` {DD/MM/YYYY,YYYY-MM-DD,MM/DD/YYYY};
`defaultCurrency` ISO-4217 (`Currency.getInstance`); `currencyDisplayStyle` {SYMBOL,CODE}; `decimalPrecision` 0–4;
`financialYearStartMonth` 1–12; `monthlyReportingStartDay` 1–28; `timezone` must be a valid `ZoneId`;
`country` 2 upper-case letters; `defaultTxDateRange` {30D,MONTH,90D,FY}; `chartStyle` {BAR,LINE,AREA};
`defaultLandingPage` must be an in-app path starting with a single `/`.

### 3.1 Password change (security-critical)
1. Verify `currentPassword` against the stored BCrypt hash. Wrong → **400** `Current password is incorrect.`
   (**never 401** — the SPA treats any 401 on a non-auth URL as an expired session and signs the user out).
2. `newPassword` must satisfy `AuthService.validatePasswordPolicy`, must equal `confirmPassword`, and must differ from the current password.
3. Throttle wrong-current-password attempts per user with `LoginAttemptService` (key `pwd-change:<userId>`) → **429**.
4. On success: store new hash; **revoke all of the user's other sessions** (keep the current one); record `PASSWORD_CHANGED`. Passwords are never logged.

### 3.2 Per-user security activity
New table `user_security_events`. Recorded: `LOGIN_SUCCESS`, `LOGIN_FAILED` (only when the email maps to a user), `LOGOUT`,
`PASSWORD_CHANGED`, `PASSWORD_CHANGE_FAILED`, `PROFILE_UPDATED`, `SESSION_REVOKED`, `ROLE_CHANGED` (written to the *target* user by the admin flow).
No IP addresses, no user-agent strings, no secrets.

## 4. Database contract (Flyway `V26__personal_settings_ownership.sql`; never edit V1–V25)

* `user_preferences`: add `user_id VARCHAR(36)` → FK `users(id) ON DELETE CASCADE`, **UNIQUE**. Existing `DEFAULT` row is **kept untouched** (`user_id` NULL, legacy, never read or written by the app). For every existing **ADMIN** user insert a row copying the `DEFAULT` row's values (admins were the only people who could edit it, so their current settings are preserved). USER rows are created lazily from entity defaults — **never** from the admin's values.
* `notification_preferences`: add `user_id` (nullable FK, cascade); replace the global `UNIQUE(alert_key)` with `UNIQUE(user_id, alert_key)` plus a partial unique index on `alert_key WHERE user_id IS NULL` for the template catalogue. Rows with `user_id IS NULL` are the **template catalogue** (never exposed). For every ADMIN copy all template rows with their current values. Per-user rows for others are created lazily and idempotently (unique constraint + conflict-safe insert).
* `user_security_events(id, user_id FK cascade, event_type, outcome, created_at)` + index `(user_id, created_at DESC)`.
* No destructive change to existing columns/data; migration must be re-runnable-safe where Flyway allows and tested against a database that already holds V25 data (including 0 users and ≥1 admin).
* JPA stays `ddl-auto=validate`: entities updated to match.

## 5. Centralized permissions (frontend, `src/security`)

Personal (both roles): `profile.view.self`, `profile.update.self`, `preferences.view.self`, `preferences.update.self`,
`notifications.view.self`, `notifications.update.self`, `security.password.change.self`,
`security.activity.view.self`, `security.sessions.manage.self`.

Administrative (ADMIN only): `household.manage` (replaces `settings.manage`), `merchant-rules.manage` (replaces `rules.manage`),
`ai.configure` (new), `rag.manage`, `security-events.view` (new), `backup.manage`, `diagnostics.view` (replaces `diagnostics.access`),
plus unchanged `bank-passwords.manage`, `accounts.configure`, `assistant.access`, `imports.manage`, `statements.import`, `mailbox.access`, `users.manage`.

`/settings` is now reachable by every signed-in role; **sections** are gated:

| Section (`?section=`) | Group | Requirement |
|---|---|---|
| `profile` | Personal | `profile.view.self` |
| `security` | Personal | anyOf `security.password.change.self`, `security.activity.view.self`, `security.sessions.manage.self` |
| `preferences` (appearance + regional/format) | Personal | `preferences.view.self` |
| `notifications` | Personal | `notifications.view.self` |
| `household`, `accounts`, `automation`, `budgets`, `statement`, `integrations` | Administration | `household.manage` (bank-password card also `bank-passwords.manage`) |
| `rules` | Administration | `merchant-rules.manage` |
| `ai` | Administration | `ai.configure` (RAG buttons `rag.manage`) |
| `security-events` (was admin "Security & Privacy") | Administration | `security-events.view` |
| `backup` | Administration | `backup.manage` |
| `diagnostics` | Administration | `diagnostics.view` |

Direct URL to a section the user may not open renders the in-place **Access denied** page (not a silent redirect) and
mounts/fetches nothing. Unknown section → overview. Settings navigation is visible to everyone; Administration group is not rendered for USER.

## 6. Frontend data flow
* New `services/api/me.ts` (profile, preferences, notifications, password, activity, sessions) — all via `services/http/client.ts`.
* `UserPreferencesContext` loads **`/me/preferences`** when the session is ready (`preferences.view.self`), applies theme/format immediately after save (no reload), keys cached data to the user id, and clears on logout/user switch (react-query cache is already cleared by `AuthContext`).
* A wrong current password is shown as a field error and must never trigger sign-out.

## 7. Verification matrix (what each suite must prove)
IDOR/ownership (backend integration, two real users + admin): A cannot read/modify B's profile, preferences, notifications, activity, sessions (including by guessing/forging ids, body `userId`, mass-assignment of `role`/`email`); USER gets 403 on every `/settings-center/**`; ADMIN keeps every existing admin endpoint and has its own separate personal data; preferences persist across sessions; password change revokes other sessions, rejects wrong current (400, not 401), throttles (429); ADMIN's migrated preferences preserved and USER does not inherit them. Frontend: sections per role, direct-URL denial, forms load/save, cache cleared on logout/switch, 401 vs 403 handling.

## 8. Agent ownership (no two agents edit the same file)
| Agent | Owns |
|---|---|
| Architect (lead) | this file, `src/security/**`, route policy, final integration |
| Database | `V26__*.sql`, `UserPreference`, `NotificationPreference`, new `UserSecurityEvent` entity + repositories |
| Backend | `controller/api/Me*Controller`, `service/me/**`, DTOs, `AuthService`/`AuthController` hooks, `SecurityConfig`, `SettingsCenterController`/`SettingsPreferencesService`/`SettingsOverviewService` cleanups, existing backend unit tests that must change |
| QA-backend | new backend integration tests only |
| Frontend | `src/features/settings/**`, `src/services/api/{me,settingsCenter}.ts`, `src/context/UserPreferencesContext.tsx`, `Navigation` entry |
| QA-frontend | `frontend/tests/**` |
| Security | read-only audit |
