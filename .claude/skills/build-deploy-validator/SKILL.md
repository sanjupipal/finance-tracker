---
name: build-deploy-validator
description: Use when validating Gradle/Vite builds, Docker Compose services (backend + frontend), AI provider env settings, or runtime HTTP health checks.
---

# Build & Deploy Validator

## Scope
Local build packaging, Dockerfiles (`Dockerfile`, `frontend/Dockerfile`), `docker-compose.yml`, Nginx proxy (`frontend/nginx.conf`), and runtime API smoke checks.

## Prerequisites & Required References
- Read [tech-stack.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/tech-stack.md) and [development-workflow.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/development-workflow.md).
- Inspect `docker-compose.yml` (note: only `backend` and `frontend` services exist; `ollama` profile no longer exists).

## Workflow
1. Validate backend build/tests (`./gradlew clean test --offline --no-daemon`, or `./gradlew clean build` when online).
2. Validate frontend checks (`cd frontend && npm run lint && npm test && npm run build`).
3. Validate Compose syntax (`docker compose config --quiet`).
4. If runtime verification is requested, start containers (`docker compose up -d --build`) with explicit `AI_PROVIDER` (`openrouter`, `opencode`, or `none`) and verify HTTP responses.
5. Record exact `PASS` / `FAIL` / `BLOCKED` / `NOT TESTED` outcomes.

## Implementation Standards
- Backend container exposes `:8080` (`SPRING_PROFILES_ACTIVE=docker`, `finance_data:/app/data`).
- Frontend Nginx container exposes `:3000`→`80`, proxying `/api/` and `/assistant/` to `http://backend:8080`.
- When using `AI_PROVIDER=opencode`, `backend` reaches host `opencode serve` via `http://host.docker.internal:4096`.

## Restrictions
- Never run destructive volume resets (`docker compose down -v`) against user data without explicit User authorization.
- Never claim runtime endpoints passed without executing live checks.

## Verification Commands
```bash
docker compose config --quiet
curl -i http://localhost:8080/api/v1/dashboard/goals
curl -i http://localhost:3000/
curl -i -X POST http://localhost:8080/assistant/ask -H 'Content-Type: application/json' -d '{"question":"What is my summary?"}'
```

## Failure Handling
If Docker daemon is unavailable or offline Checkstyle cache is missing, report the check as `BLOCKED` with the exact error instead of masking it.

## Expected Deliverables
Verified build/Docker/endpoint matrix distinguishing `PASS`, `FAIL`, `BLOCKED`, and `NOT TESTED`.
