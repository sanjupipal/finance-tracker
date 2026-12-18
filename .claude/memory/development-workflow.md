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

## 5. Standard Feature Delivery & Debugging Workflow

1. Clarify scope & DoR (`product-owner`) → architectural/schema review if needed (`solution-architect`).
2. Coordinate sequencing (`lead-engineer` / `scrum-master`).
3. Implement sequentially/safely: Flyway migration (`database-engineer`) → Backend service/DTO/API (`backend-engineer`) → Frontend service/UI (`frontend-engineer`).
4. Verify tests (`qa-engineer`) → Independent review (`code-reviewer` + `security-reviewer` when security-sensitive) → Quality gate (`qa-lead`).
5. Update `.claude/memory/` when long-term facts, issues, or decisions change.
