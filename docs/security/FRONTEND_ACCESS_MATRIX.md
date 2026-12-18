# Frontend Access Matrix (Role-Based UI Guards)

> **The backend is the security boundary.** Frontend guards only keep users from being shown
> screens and controls the backend would reject with `403`. Nothing here weakens or replaces
> backend authorization, and the frontend never decides a role: it comes from `GET /api/v1/auth/me`.

## 1. Where the policy lives (single source of truth)

| File (`frontend/src/security/`) | Responsibility |
|---|---|
| `roles.ts` | `Role = 'ADMIN' \| 'USER'`; `resolveRole()` rejects anything else (unknown / differently-cased roles → `null`) |
| `permissions.ts` | All capability identifiers; `Requirement` = one permission, or explicit `{ anyOf }` / `{ allOf }` |
| `role-permissions.ts` | The **only** role → permission grants. Unknown role ⇒ no permissions |
| `authorization.ts` | Pure, deny-by-default checks (`hasPermission`, `satisfies`, …) |
| `route-permissions.ts` | `ROUTE_POLICIES`, `TAB_POLICIES`, `NAV_ITEMS`, `canAccessPath()`, `firstAccessiblePath()` |
| `useAuthorization.ts` | `useAuthorization()`, `usePermission()`, `useRole()`, `useActionAccess()`, `useTabAccess()` |
| `PermissionGuard.tsx` | `<PermissionGuard permission / anyOf / allOf / role fallback>`; no condition ⇒ renders nothing |

Router (`app/router.tsx`), `ProtectedRoute`, `Navigation`, dashboard shortcuts, tabs and panel
controls all consume this module. `PAGES: Record<AppPath, ReactNode>` makes the compiler reject a
route without a policy. A test fails the build if a role literal or `isAdmin` appears outside
`src/security` and `AuthContext`.

## 2. Backend authorization (authoritative; `SecurityConfig.java`, first match wins)

| Backend rule | Access |
|---|---|
| `GET /api/v1/health` · `POST /auth/register`, `/auth/login` | public |
| `/auth/me`, `/auth/logout` | authenticated |
| `/api/v1/admin/**` | ADMIN |
| `GET /settings/{categories,persons,accounts}`, `POST /settings/{person,account}` | USER + ADMIN |
| `/dashboard/**`, `/inbox/**`, `/duplicates/**`, `/transactions/**`, `/budgets/**`, `/goals/**`, `/investments/**`, `/bills/**`, `/subscriptions/**`, `/credit-cards/**`, `/accounts/**`, `/net-worth`, `/insights` | USER + ADMIN (owner-scoped) |
| **everything else** under `/api/v1/**` and `/assistant/**` (`settings-center/**`, `settings/bank-passwords/**`, `settings/rule*`, `PUT/DELETE settings/{person,account}/{id}`, `import/**`, `statements/**`, `mailbox/**`, `chat/**`, `assistant/briefing`, `tags`) | **ADMIN** (default-deny) |

No `@PreAuthorize`/method security exists; `SecurityConfig` is the only gate. `role` is exactly
`ADMIN` or `USER` (DB CHECK constraint), and the role is re-read from the DB on every request, so a
role change takes effect immediately on the server.

## 3. Route inventory

| Route | Page | Permission | ADMIN | USER |
|---|---|---|---|---|
| `/login`, `/register` | auth (guest-only) | — (redirect if signed in) | – | – |
| `/` | Overview | `dashboard.view` | ✅ | ✅ |
| `/dashboard` | redirect → `/` (keeps query) | `dashboard.view` | ✅ | ✅ |
| `/transactions` | Transactions | `transactions.view` | ✅ | ✅ |
| `/review` | Transactions › review tab | `transactions.review` | ✅ | ✅ |
| `/import` | Transactions › sources tab | `imports.manage` | ✅ | ❌ 403 page |
| `/mailbox` | Transactions › sources tab | `mailbox.access` | ✅ | ❌ 403 page |
| `/planning` | Planning | any of `budgets.view`, `bills.view`, `goals.view` | ✅ | ✅ |
| `/budget` · `/subscriptions` · `/goals` | Planning tabs | `budgets.view` · `bills.view` · `goals.view` | ✅ | ✅ |
| `/insights` | Insights | `insights.view` | ✅ | ✅ |
| `/wealth` | Wealth | any of `accounts.view`, `investments.view`, `creditcards.view` | ✅ | ✅ |
| `/investments` · `/credit-cards` | Wealth tabs | `investments.view` · `creditcards.view` | ✅ | ✅ |
| `/assistant` | AI assistant | `assistant.access` | ✅ | ❌ 403 page |
| `/settings` | Settings (Personal + Administration) | any personal `*.self` permission, or any administration permission; each section applies its own rule (§3b) | ✅ all sections | ✅ Personal sections only |
| `*` | redirect → `/` | — | | |

### Tabs (`TAB_POLICIES`) — a denied tab is not rendered and never fetches

| Page | Tab | Permission | USER |
|---|---|---|---|
| `/transactions` | All Transactions | `transactions.view` | ✅ |
| | Needs Review & Duplicates | `transactions.review` | ✅ |
| | Import & Sources | any of `imports.manage`, `statements.import`, `mailbox.access` | ❌ hidden; `?tab=sources` falls back to the first permitted tab |
| `/planning` | Budgets / Bills / Goals | `budgets.view` / `bills.view` / `goals.view` | ✅ |
| `/wealth` | Accounts / Investments / Cards | `accounts.view` / `investments.view` / `creditcards.view` | ✅ |

### 3b. Settings sections (`security/settings-sections.ts`, single source)

| `?section=` | Group | Requirement | USER |
|---|---|---|---|
| `profile` | Personal | `profile.view.self` | ✅ |
| `security` (password, activity, sessions) | Personal | any of `security.password.change.self`, `security.activity.view.self`, `security.sessions.manage.self` | ✅ |
| `preferences` (appearance + regional/format; legacy `appearance` maps here) | Personal | `preferences.view.self` | ✅ |
| `notifications` | Personal | `notifications.view.self` | ✅ |
| `household`, `accounts`, `automation`, `budgets`, `statement`, `integrations` | Administration | `household.manage` (bank-password vault card also `bank-passwords.manage`) | ❌ |
| `rules` | Administration | `merchant-rules.manage` | ❌ |
| `ai` | Administration | `ai.configure` (RAG clear/reindex also `rag.manage`) | ❌ |
| `security-events` (system security & privacy) | Administration | `security-events.view` | ❌ |
| `backup` | Administration | `backup.manage` | ❌ |
| `diagnostics` | Administration | `diagnostics.view` | ❌ |

A direct URL to a section the user may not open (e.g. USER at `/settings?section=rules`) renders the in-place
Access denied page and mounts/fetches nothing. Personal data is served by `/api/v1/me/**`; administration by
`/api/v1/settings-center/**` (ADMIN only). See `PERSONAL_SETTINGS_DESIGN.md`.

## 4. Permission matrix

| Permission | Backend endpoints it mirrors | ADMIN | USER |
|---|---|---|---|
| `dashboard.view` | `/dashboard/**`, `/net-worth` | ✅ | ✅ |
| `insights.view` | `/insights` | ✅ | ✅ |
| `reference.view` | `GET /settings/{categories,persons,accounts}` | ✅ | ✅ |
| `transactions.view` / `.create` / `.update` / `.delete` | `/transactions/**` | ✅ | ✅ |
| `transactions.review` | `/transactions/review`, approve/reject, `/duplicates/**`, `/inbox/**` | ✅ | ✅ |
| `accounts.view` / `accounts.manage` | `/accounts/**`, `POST /settings/account` | ✅ | ✅ |
| `budgets.*`, `bills.*`, `goals.*`, `investments.*`, `creditcards.*` (`view`/`manage`) | matching `/…/**` | ✅ | ✅ |
| `accounts.configure` | `PUT/DELETE /settings/account/{id}` | ✅ | ❌ |
| `imports.manage` | `/import/**` | ✅ | ❌ |
| `statements.import` | `/statements/**` | ✅ | ❌ |
| `mailbox.access` | `/mailbox/**` | ✅ | ❌ |
| `assistant.access` | `/chat/**`, `/assistant/**` (incl. `assistant/briefing`) | ✅ | ❌ |
| `profile.*.self`, `preferences.*.self`, `notifications.*.self` | `/api/v1/me/{profile,preferences,notification-preferences}` (own data only) | ✅ | ✅ |
| `security.password.change.self`, `security.activity.view.self`, `security.sessions.manage.self` | `/api/v1/me/{password/change,security-activity,sessions}` (own data only) | ✅ | ✅ |
| `household.manage` | `/settings-center/{overview,household-preferences,members,accounts,cards}` | ✅ | ❌ |
| `ai.configure` | AI/privacy section of `/settings-center/household-preferences` | ✅ | ❌ |
| `security-events.view` | `/settings-center/security-events` | ✅ | ❌ |
| `merchant-rules.manage` | `/settings/rule*`, `/settings-center/rules/**` | ✅ | ❌ |
| `bank-passwords.manage` | `/settings/bank-passwords/**` | ✅ | ❌ |
| `backup.manage` | `/settings-center/backup/**`, `/settings-center/storage/**`, `/settings/{export,import}` | ✅ | ❌ |
| `rag.manage` | `/settings-center/rag/**` | ✅ | ❌ |
| `diagnostics.view` | `/settings-center/diagnostics` | ✅ | ❌ |
| `users.manage` | `/api/v1/admin/users` | ✅ | ❌ (**no UI exists**; defined for completeness) |

Page-level controls (hidden, not disabled, when denied): create/edit/delete on Budgets, Bills,
Goals, Investments, Credit Cards, Ledger (create / delete / bulk update), Review (approve, reject,
duplicate resolve), Accounts (add + balance = `accounts.manage`; edit + archive =
`accounts.configure`); "Ask AI" entry points (`assistant.access`); "+ Add Transaction"
(`transactions.create`).

## 5. Session and error handling

| Situation | Behaviour |
|---|---|
| Session loading | `LoadingState`; no protected content, no grants (`useAuthorization().isReady === false` ⇒ `can()` is false) |
| Unauthenticated / `401` | Redirect to `/login`, preserving `from`; expired sessions show a notice. After login, go to `from` only if the role may open it, else `/` |
| Authenticated, role lacks permission (route) | **Access denied (403)** page rendered in place (no redirect loop); shows the user's role and a back-to-overview link |
| Unrecognised role | Treated as holding no permissions; every protected route shows Access denied |
| Unexpected backend `403` | Fixed-copy `AccessNotice` banner (no raw server text, no sign-out) and a single throttled `/auth/me` re-sync; a role change clears the query cache and re-evaluates every guard |
| Logout | Auth state and query cache cleared; preferences cleared and DOM prefs reset |

## 6. Known limits / risks (honest list)

1. **Resolved:** personal preferences, notifications, profile and security are now per-user (`/api/v1/me/**`, migration V26).
   Household members, account/card settings, AI and system configuration remain administrator-only. **Email cannot be
   changed** (read-only) because no verification flow exists.
2. **ADMIN-only data is not owner-scoped** (mailbox, chat, settings-center, import). Never open those
   endpoints to USER without adding scoping; `GET /chat/conversations/{id}/messages` has no ownership check.
3. `GET /api/v1/mailbox/callback` falls under the ADMIN rule (an unauthenticated OAuth redirect gets
   401) while `/callback` is public; `ApiTokenAuthFilter` lists the former as public. Pre-existing; untouched.
4. Insights "Liquid Runway" uses `/dashboard/runway` for roles without `assistant.access`, since the
   briefing endpoint is ADMIN-only.
5. `users.manage` has no UI yet.
6. Frontend permission checks are a UX convenience; a tampered client still receives `403`/`401` from the backend.
