# Authentication Operations Runbook

Operational procedures for Finance Tracker AI authentication. No credentials belong in this file,
in git, in logs, or in `.claude/memory/`.

## Architecture in one paragraph

Browser and API share one origin: nginx (docker compose) or Firebase Hosting rewrites (Cloud Run) forward
`/api/**` to the backend. Login creates an HttpOnly, SameSite=Lax session cookie backed by PostgreSQL
(Spring Session JDBC, tables `spring_session*`), so every instance shares sessions and a restart or rolling
deploy does not log users out. State-changing requests carry the CSRF token from the readable `XSRF-TOKEN`
cookie in an `X-XSRF-TOKEN` header. Roles (`USER`, `ADMIN`) are re-read from the database on every request.
Finance rows carry `owner_user_id`; every query is scoped to the authenticated user.

## Bootstrap administrator

The first administrator is created at backend start from configuration. Self-registration can never create an
ADMIN.

| Setting | Purpose |
|---|---|
| `APP_BOOTSTRAP_ADMIN_EMAIL` | Admin login. Required to enable bootstrap. |
| `APP_BOOTSTRAP_ADMIN_PASSWORD_FILE` | Path to a file containing the password (preferred: Docker secret, Cloud Run Secret Manager volume). |
| `APP_BOOTSTRAP_ADMIN_PASSWORD` | Plain variable alternative for local development only. |
| `APP_BOOTSTRAP_ADMIN_NAME` | Display name (default `Administrator`). |
| `APP_BOOTSTRAP_ADMIN_RESET` | `true` for one start only, to reset the password (see recovery). |

Rules enforced by `BootstrapAdminService`:

- Missing account: created with role ADMIN (password must satisfy the password policy).
- Existing account: promoted only if the configured password **matches** it. Otherwise bootstrap is skipped and
  nothing is promoted or reassigned, so someone who registered the admin email first cannot gain ADMIN.
- Credentials are never logged. Logs contain user ids and the outcome only.
- Legacy rows with no owner (`owner_user_id IS NULL`) in accounts, persons, transactions, budgets, goals,
  investments, bills and credit_cards are assigned to the bootstrap administrator **once**, the first time it
  runs. Use the same bootstrap email on every environment start; a different email later would not take over
  rows that are already assigned.

### Initial setup (local compose)

1. Choose a strong password (at least 8 characters, a letter and a digit; longer is better).
2. Put it in an untracked `.env` next to `docker-compose.yml`, or export it in your shell:
   `APP_BOOTSTRAP_ADMIN_EMAIL=you@example.com`, `APP_BOOTSTRAP_ADMIN_PASSWORD=...`.
3. `docker compose up -d`. Check the backend log for `Bootstrap administrator created`.
4. Remove the password variable from your shell history/environment once the account exists. It is only
   consulted at start-up; later starts verify it but never overwrite the stored hash.

### Cloud Run

Store the password in Secret Manager and mount it as a file rather than an environment variable:

```
gcloud secrets create bootstrap-admin-password --data-file=-    # paste the password, then Ctrl-D
gcloud run services update finance-tracker-backend --region=asia-south1 \
  --set-env-vars=SPRING_PROFILES_ACTIVE=prod,APP_BOOTSTRAP_ADMIN_EMAIL=you@example.com,APP_BOOTSTRAP_ADMIN_PASSWORD_FILE=/secrets/bootstrap-admin-password \
  --set-secrets=/secrets/bootstrap-admin-password=bootstrap-admin-password:latest
```

### Recovery (forgotten admin password or locked-out administrator)

1. Create a new secret version (or choose a new password locally).
2. Start the backend once with `APP_BOOTSTRAP_ADMIN_RESET=true` and the **same** `APP_BOOTSTRAP_ADMIN_EMAIL`.
   The log shows `Bootstrap administrator password reset by operator request: id=...`.
3. Remove `APP_BOOTSTRAP_ADMIN_RESET` and restart. Existing sessions of that user keep working until they
   expire; to force sign-out, delete rows from `spring_session` where `principal_name` is the user id.
4. If the email belongs to an account you do not recognise, investigate before resetting: the reset takes over
   that account.

### Another administrator

An existing ADMIN can promote any user at `PATCH /api/v1/admin/users/{id}/role`. The last ADMIN cannot be
demoted and nobody can demote themselves.

## Login throttling

Failed logins are counted per normalized email in the `login_attempts` table (shared by all instances, using
the database clock): 5 failures within 15 minutes returns HTTP 429, a success resets the counter. The key does
not include the client address because behind nginx and Cloud Run every request shares the proxy address.
Trade-off: someone can lock a known email address for 15 minutes by guessing wrongly. Add an edge rate limit
(Cloud Armor, nginx `limit_req`) if that matters for your threat model.

## Cookies, CSRF, CORS and proxying

- `SESSION_COOKIE_SECURE=true` (set automatically by the `prod` profile) is required whenever the site is served
  over HTTPS.
- The reverse proxy must forward `Host`, `X-Forwarded-Host` and `X-Forwarded-Proto` (the shipped `nginx.conf`
  does, honouring an upstream `X-Forwarded-Proto` from a load balancer). The backend runs with
  `server.forward-headers-strategy=framework`, so browser `Origin` headers match and are not treated as
  cross-origin. Do not expose the backend port directly to the internet; only the proxy should reach it.
- CORS stays `allowCredentials(false)`: cookie auth is same-origin only, by design. Do not add credentialed
  cross-origin origins.
- **Firebase Hosting caveat (not verified in this repository):** Firebase Hosting documents that only a cookie
  named `__session` is forwarded to Cloud Run. The default `JSESSIONID` and `XSRF-TOKEN` cookies would not
  survive that path. Before relying on Firebase rewrites, test sign-in on the deployed URL. The session cookie
  name is configurable (`SESSION_COOKIE_NAME`), but the CSRF cookie name is not, so the safe option is to serve
  the SPA from the nginx container on Cloud Run (same as docker compose) and proxy `/api` from there.

## Legacy data and ownership

Legacy rows are assigned only by `BootstrapAdminService`, never guessed in SQL. To move them to a different
account later, take a backup first, then update inside a transaction, for example:

```
BEGIN;
UPDATE accounts SET owner_user_id = '<new user id>' WHERE owner_user_id = '<old admin id>';
-- repeat for persons, transactions, budgets, goals, investments, bills, credit_cards
-- verify counts, then COMMIT (or ROLLBACK)
```

## Known limitations

- Registration answers 409 for an existing email (account enumeration) and is not throttled.
- Sessions have an idle timeout (30 minutes) but no absolute lifetime.
- Mailbox/Gmail, statement import, settings centre, bank passwords, chat/assistant, RAG, diagnostics and
  statement imports are ADMIN-only and not per-user scoped. Staged statement imports have no owner column, so
  any ADMIN can commit any staged import; chat conversations have no owner; the Google OAuth `state` is kept in
  server memory and is not bound to a session.
- Merchant rules, categories and tags are shared reference data.

## Browser end-to-end tests

`frontend/e2e/*.e2e.ts` runs against a live stack: `cd frontend && npm run test:e2e`
(`E2E_BASE_URL` defaults to `http://127.0.0.1:3000`; set `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` to include
the ADMIN journeys). The tests create `example.test` accounts; remove them with the cleanup procedure your
operations team approves, after taking a backup.
