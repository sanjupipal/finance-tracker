# Finance Tracker AI System Architecture (Verified)

## 1. Top-Level Directories
- `.claude/agents/`: Contains 14 agent definitions (solution-architect.md, lead-engineer.md, scrum-master.md, backend-technical-lead.md, frontend-technical-lead.md, qa-lead.md, backend-engineer.md, frontend-engineer.md, database-engineer.md, qa-engineer.md, code-reviewer.md, security-reviewer.md, release-manager.md, product-owner.md).
- `.claude/memory/`: Contains 6 files (engineering-decisions.md, architecture.md, tech-stack.md, development-workflow.md, known-issues.md, changelog.md).
- `.git/`: Contains 1872+ files (description, hooks, objects, etc.).

## 2. Tracked Files at HEAD
- `docker-compose.yml`: `/home/sanju/Desktop/FNC-app/Backend/docker-compose.yml`
- `Dockerfile*`: `/home/sanju/Desktop/FNC-app/Backend/Dockerfile`, `/home/sanju/Desktop/FNC-app/frontend/Dockerfile`
- `nginx.conf`: Not found in `src/main/resources/`; found at `/home/sanju/Desktop/FNC-app/frontend/nginx.conf`
- `application*.yml`: 
  - `/home/sanju/Desktop/FNC-app/Backend/src/main/resources/application.yml`
  - `/home/sanju/Desktop/FNC-app/Backend/src/main/resources/application-prod.yml`
  - `/home/sanju/Desktop/FNC-app/Backend/src/main/resources/application-docker.yml`

## 3. Service Topology
- **Backend**: Spring Boot Java (JAR), runs on port 8080 (container), health check on `/api/v1/health`.
- **Frontend**: React/Vite + Nginx, serves SPA on port 3000 (host) → 8080 (container), health check on `http://127.0.0.1/`.
- **PostgreSQL**: Runs on port 5432 (container), health check via `pg_isready`.
- **Flyway Migrations**: V1-V26 in `Backend/src/main/resources/db/migration/` (PostgreSQL 16).
- **OCR**: Tesseract (command configurable via `OCR_TESSERACT_CMD`).
- **Google OAuth**: Uses `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`.
- **AI Providers**: OpenRouter (default), OpenCode, or none via `AI_PROVIDER` config.

## 4. Obsolete Configurations
- `ollama`: Not referenced in any config files (only tesseract mentioned for OCR).
- `openrouter` old: `AI_PROVIDER` defaults to `openrouter` but no version indication; `OPENROUTER_MODEL` defaults to `google/gemini-2.5-flash-lite`.
- `finance_data` volume: Not present; only `finance-postgres-data` volume for PostgreSQL.
- `api/v1/health` endpoint: Health check exists (tested via `curl` on port 8080).
- `${POSTGRES_PASSWORD:-finance_app}`: Not present; uses `${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}` (fails if not set).
- `${APP_CORS_ALLOWED_ORIGINS:-http://localhost:3000,http://localhost:5173}`: Defaults to these origins.

## 5. Deployment Architecture Diagram
Centralized root-level `docker-compose.yml` deploys:

```
[PostgreSQL] (finance-postgres-data volume) 
      │
      ▼
[Backend] (Spring Boot) 
  - Port 8080 (container) → 127.0.0.1:8080 (host)
  - Health check: /api/v1/health
  - Depends on: PostgreSQL (healthy)
  - Environment: SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/finance_tracker

      │
      ▼
[Frontend] (React/Vite + Nginx)
  - Port 3000 (host) → 8080 (container)
  - Health check: http://127.0.0.1/
  - Depends on: Backend (healthy)
  - Serves: SPA at / (Nginx config: try_files $uri $uri/ /index.html)
  - Proxies: /api/* and /assistant/* → http://backend:8080

Networking: Docker bridge network with extra_hosts for host.docker.internal
```

## 6. Conflicting Ports
- **8080**: Backend container port (mapped to 127.0.0.1:8080 host port) - no conflict.
- **3000**: Frontend exposed port (mapped to 127.0.0.1:3000 host port) - no conflict with 8080 since frontend proxies to backend:8080 internally.
- **80**: Nginx container port (mapped to 3000 host port) - no conflict.

## 7. Ownership Matrix
- `docker-compose.yml`: `solution-architect` (infrastructure definition)
- `Dockerfile*` (Backend & Frontend): `backend-engineer` and `frontend-engineer` (build configuration)
- `nginx.conf`: `frontend-technical-lead` (frontend configuration)
- `application*.yml`: `backend-technical-lead` (Spring Boot configuration)

## 8. Access Control & Personal Settings (Verified 2026-12-18)
- **Database is PostgreSQL 16 + Flyway (latest V26) + Spring Session JDBC** (verified in code 2026-12-18); any SQLite wording in older sections is historical.
- **Backend authorization is URL-based in `SecurityConfig`** (first match wins, no `@PreAuthorize`): USER+ADMIN for dashboard, transactions, budgets, goals, investments, bills, subscriptions, credit-cards, accounts, net-worth, insights, reference reads, and `/api/v1/me/**`; everything else under `/api/v1/**` is ADMIN-only. Role is re-read from the DB on every request.
- **`/api/v1/me/**`**: profile (name only), preferences, notification-preferences (SYSTEM-category alerts only for ADMIN), `password/change`, `security-activity`, `sessions`. Services in `service/me/`; DTO records in `dto/me/`.
- **Per-user tables:** `user_preferences` (UNIQUE user_id), `notification_preferences` (UNIQUE user_id+alert_key; NULL-owner rows are seed templates), `user_security_events` (90-day retention). USER rows are created lazily from entity defaults.
- **Frontend:** `frontend/src/security/` is the only place that knows role names; pages ask for permissions (`usePermission`, `PermissionGuard`, `canAccessPath`). Settings page = Personal group + Administration group, section visibility from `settings-sections.ts`.

## 9. Datasource & Connection Pool (Verified 2026-12-19, deployed)
- One jar for Cloud SQL, Neon and local; `DB_URL`/`DB_USERNAME`/`DB_PASSWORD` override `SPRING_DATASOURCE_*` in all profiles.
- Hikari: max 3, min-idle 0, idle-timeout 180 s; Spring Session cleanup cron off.
- A request must never need two connections (no `REQUIRES_NEW` inside a transaction); covered by `SmallPoolConcurrencyTest`.
- Details: `docs/database-migration/DATASOURCE-CONFIGURATION.md`.

## 10. Production Database (Verified 2026-12-19)
- Backend uses Neon Free (Singapore, PostgreSQL 15), database `finance_tracker`, role `finance_app`, secret `neon-finance-db-password`. Started empty; Cloud SQL data was not migrated (owner's choice).
- Admin password comes from secret `finance-admin-password`; `APP_BOOTSTRAP_ADMIN_RESET=false` on Cloud Run.
- Cloud SQL `finance-pg` is STOPPED, not deleted. Deletion awaits owner confirmation.
- Encrypted pre-switch backup: `~/finance-backups/`, passphrase file `~/.config/finance-backup/key`.
- Secret `neon-finance-trial-direct-url` (owner role) names a database that no longer exists; connect with `PGDATABASE=postgres`.
