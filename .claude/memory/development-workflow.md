# Development Workflow (Verified Commands)

> Commands below were verified against `build.gradle.kts`, `frontend/package.json`, `docker-compose.yml`, and direct execution on 2026-12-11.

## 1. Backend (Spring Boot / Gradle)

- **Run local server (`:8080`):**
  ```bash
  cd Backend && ./gradlew bootRun
  ```
- **Run full build (compile + Checkstyle + tests + JaCoCo + bootJar) — requires network or full Gradle cache:**
  ```bash
  ./gradlew clean build
  ```
- **Run backend tests, JaCoCo & Checkstyle offline (verified 57/57 PASS on 2026-12-11):**
  ```bash
  ./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon
  ```
- **Run a single test class:**
  ```bash
  ./gradlew test --tests com.financetracker.ai.service.TransactionServiceTest
  ```
- **Note on Sandbox / Offline Environment:** `./gradlew` writes wrapper locks into `~/.gradle`; if `~/.gradle` is read-only or offline, Checkstyle (`10.12.5`) fails if its plugin dependencies are not yet cached (`--offline` skips remote resolution).

## 2. Frontend (React + Vite)

Run from `frontend/`:
- **Install dependencies:** `npm ci`
- **Dev server (`:5173`, proxies `/api` and `/assistant` to `http://localhost:8080`):** `npm run dev`
- **Lint (verified PASS):** `npm run lint`
- **Format check:** `npm run format:check`
- **Unit tests via Vitest (verified 11/11 PASS):** `npm test`
- **Production TypeScript + Vite build (verified PASS):** `npm run build`

Combined frontend verification gate:
```bash
cd frontend && npm run lint && npm test && npm run build
```

## 3. Database & Flyway Migration Workflow

1. Inspect existing migrations in `Backend/src/main/resources/db/migration/` (`V1` through `V26`).
2. **Never modify an applied migration.** Create `V<next>__<short_description>.sql`.
3. Update or create the matching JPA entity in `src/main/java/com/financetracker/ai/domain/entity/` so `spring.jpa.hibernate.ddl-auto=validate` succeeds on boot.
4. Add or update repository tests (`@DataJpaTest`) and verify startup against a clean PostgreSQL 16 database, as Testcontainers provides (never reset a user's persistent DB as a debugging shortcut).

## 4. Docker Compose Workflow

- **Validate Compose config (verified PASS):**
  ```bash
  docker compose config --quiet
  ```
- **Start stack (`backend` on `:8080`, `frontend` on `:3000`):**
  ```bash
  docker compose up -d --build
  ```
- **Select AI provider via environment:** `AI_PROVIDER=openrouter` (default), `AI_PROVIDER=opencode` (connects to host `opencode serve` at `http://host.docker.internal:4096`), or `AI_PROVIDER=none`.
- **Inspect logs:** `docker compose logs -f backend`

## 4a. Continuous Deployment (`deploy` branch) — verified 2026-12-19

- **Workflow:** `.github/workflows/deploy.yml`. Triggers on push to `deploy` and on `workflow_dispatch`. Concurrency group `deploy-prod` (no cancel).
- **Jobs:** `test` (backend `./gradlew clean test checkstyleMain checkstyleTest --no-daemon` + frontend `npm ci && lint && test && build`, Node 22, JDK 17) → `build-push` (backend and worker images, tagged `${GITHUB_SHA}`, to Artifact Registry repo `finance-tracker-docker`) → `deploy-backend`, `deploy-worker` (Cloud Run), and `deploy-frontend` (Firebase Hosting, runs in parallel with the others after `test`).
- **Branch flow:** develop on `main`; to deploy, fast-forward `deploy` to `main` and push. Pushing `deploy` ships to production (Cloud SQL, Cloud Run, Firebase).
- **Auth:** keyless Workload Identity Federation via `google-github-actions/auth@v2`. Provider attribute condition limits it to repo `sanjupipal/finance-tracker` and ref `refs/heads/deploy`. Config comes from GitHub repo **variables** (`vars.*`), not secrets: `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_SERVICE_ACCOUNT`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_ARTIFACT_REPOSITORY`, `FIREBASE_PROJECT_ID`, `BACKEND_HEALTH_URL`, optional `GCP_DATABASE_INSTANCE`.
- **Worker runtime config is set in the workflow, not in Cloud Run by hand.** The deploy step passes the same service account, Cloud SQL connection, datasource URL/user, and `SPRING_DATASOURCE_PASSWORD` from Secret Manager (`latest`) as the backend. It sets `SPRING_FLYWAY_ENABLED=false`: the backend owns migrations. Changing these settings means editing the workflow, because `gcloud run deploy` replaces the env/secret list on each deploy.
- **Verified run 50460713358 (commit `6ea118f`):** all jobs PASS; backend `/api/v1/health` returns 200 with `db: UP`; both Cloud Run revisions Ready on the commit SHA.
- **Known pitfalls:**
  - `Backend/gradlew` must be mode `100755` in git (`git update-index --chmod=+x`). A `100644` mode fails on the runner with "Permission denied" (exit 126).
  - `gradle dependencies` in the Docker build can hit Maven Central HTTP 429. Transient; re-run failed jobs with `gh run rerun <id> --failed`.
  - `worker.Dockerfile` must create the app user only once (a duplicate `groupadd` breaks the build). Worker build context is `Backend/`, not `deployment/docker/`.
  - `firebase.json` paths are relative to its own folder, so the workflow copies it to the repo root for the run. Do not commit that copy.
  - A new Cloud Run service with no env/SA/Cloud SQL config fails startup on `localhost:5432` (Flyway).
- **Verify a run:** `gh run list --branch deploy`, `gh run view <id> --log-failed`. Local equivalents: `docker build -f Backend/Dockerfile Backend` and `docker build -f Backend/deployment/docker/worker.Dockerfile Backend`.
- **Not yet done:** `deploy.sh` still contains the broken manual phases (see Backend/deployment/gcp/deploy.sh); branch protection on `deploy` is recommended but was not confirmed.

## 5. Standard Feature Delivery & Debugging Workflow

1. Clarify scope & DoR (`product-owner`) → architectural/schema review if needed (`solution-architect`).
2. Coordinate sequencing (`lead-engineer` / `scrum-master`).
3. Implement sequentially/safely: Flyway migration (`database-engineer`) → Backend service/DTO/API (`backend-engineer`) → Frontend service/UI (`frontend-engineer`).
4. Verify tests (`qa-engineer`) → Independent review (`code-reviewer` + `security-reviewer` when security-sensitive) → Quality gate (`qa-lead`).
5. Update `.claude/memory/` when long-term facts, issues, or decisions change.
