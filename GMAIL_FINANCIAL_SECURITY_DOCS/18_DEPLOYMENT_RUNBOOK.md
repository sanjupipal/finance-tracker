# 18. Deployment, Key Management & Operations Runbook

**Date:** 2026-12-13

---

## 1. Required Environment Secrets (Never Committed to Git)

Copy `.env.example` to `.env` (gitignored via `.gitignore`) and populate:

```bash
# 1. Generate two strictly separate 32-byte base64 AES-256 keys:
openssl rand -base64 32   # -> APP_TOKEN_ENCRYPTION_KEY (Gmail OAuth tokens ONLY)
openssl rand -base64 32   # -> APP_DOCUMENT_PASSWORD_KEY (Bank/Card PDF Password Vault ONLY)

# 2. Key rotation settings:
APP_DOCUMENT_PASSWORD_KEY_VERSION=1
# When rotating to v2, put v1 material here so existing rows decrypt seamlessly during rotation:
APP_DOCUMENT_PASSWORD_PREVIOUS_KEYS=

# 3. Google OAuth 2.0 credentials (readonly scope only):
GOOGLE_CLIENT_ID=<your-client-id>
GOOGLE_CLIENT_SECRET=<your-client-secret>
GOOGLE_REDIRECT_URI=http://localhost:8080/api/v1/mailbox/callback
```

### Rotating the Bank PDF Password Encryption Key (`APP_DOCUMENT_PASSWORD_KEY`)
1. Move the existing key string into `APP_DOCUMENT_PASSWORD_PREVIOUS_KEYS="1:<old-key>"`.
2. Generate a fresh 32-byte key for `APP_DOCUMENT_PASSWORD_KEY` and set `APP_DOCUMENT_PASSWORD_KEY_VERSION=2`.
3. Restart the backend container / process.
4. Click **Rotate Keys** inside **Settings -> Connected Banks · Statement Passwords** (or call `POST /api/v1/settings/bank-passwords/rotate-keys`).
5. Verify all rules show `keyVersion = 2`, then remove `1:<old-key>` from `APP_DOCUMENT_PASSWORD_PREVIOUS_KEYS` on the next rollout.

---

## 2. Offline-Friendly Docker & Gradle Build Commands

- **Backend tests & Checkstyle**:
  `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`
- **Frontend lint, Vitest, and production bundle**:
  `cd frontend && npm run lint && npm test && npm run build`
- **Docker Compose validation & start**:
  `docker compose config`
  `docker compose up -d --build`
- **Upgrading an existing `fnc-app_finance_data` volume to non-root `appuser` (`uid=10001`)**:
  `docker run --rm -v fnc-app_finance_data:/data alpine chown -R 10001:10001 /data`
- **Live health verification**:
  `curl -sS http://localhost:8080/api/v1/health`
  `curl -sI http://localhost:3000/`

---

## 3. Troubleshooting

- **`APP_TOKEN_ENCRYPTION_KEY must be configured before storing OAuth tokens`**: Set `APP_TOKEN_ENCRYPTION_KEY` in `.env` or environment and restart backend before clicking Connect Gmail.
- **`APP_DOCUMENT_PASSWORD_KEY must be configured before saving encrypted PDF passwords`**: Set `APP_DOCUMENT_PASSWORD_KEY` (separate from `APP_TOKEN_ENCRYPTION_KEY`) before configuring bank PDF statement passwords.
- **`PASSWORD_REQUIRED` / `PASSWORD_FAILED` on a Gmail PDF attachment**: Navigate to **Settings -> Connected Banks · Statement Passwords**, add/correct the password rule (unlock if locked), then click **Retry Failed** on **Sources -> Automated Gmail Mailbox Sync**.
