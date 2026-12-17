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
- **Flyway Migrations**: V1-V15 in `src/main/resources/db/migration/`.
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