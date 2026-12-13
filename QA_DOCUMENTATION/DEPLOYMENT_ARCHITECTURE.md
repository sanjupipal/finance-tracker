# Deployment Architecture (Source-Verified)

- **Container Orchestration (`docker-compose.yml`):**
  - **`backend` (`finance-tracker-backend`):** Built from multi-stage [Dockerfile](file:///home/sanju/Desktop/Fnc-app/Dockerfile) (`eclipse-temurin:17-jdk-jammy` -> `eclipse-temurin:17-jre-jammy`, `-Xms128m -Xmx512m`), runs with `SPRING_PROFILES_ACTIVE=docker`, binds `:8080`, persists SQLite DB in named volume `finance_data:/app/data/finance-tracker-ai.db`.
  - **`frontend` (`finance-tracker-frontend`):** Built from multi-stage [frontend/Dockerfile](file:///home/sanju/Desktop/Fnc-app/frontend/Dockerfile) (`node:22-alpine` -> `nginx:alpine`), serves static bundle via [frontend/nginx.conf](file:///home/sanju/Desktop/Fnc-app/frontend/nginx.conf) on container `:80` mapped to host `:3000`, reverse-proxies `/api/` and `/assistant/` to `http://backend:8080`.
- **Observations Requiring DevOps Check Before Production Validation:**
  1. `docker-compose.yml` currently lacks explicit container `healthcheck` definitions and `backend` container `Dockerfile` lacks a `curl` binary / dedicated lightweight `/api/v1/health` probe endpoint (`ApiTokenAuthFilter` only exempts `/actuator/health`, yet `spring-boot-starter-actuator` is not in `build.gradle.kts`).
  2. Host Docker daemon is active (`Docker 29.9.3`), while host `finance-tracker-ai.db` (`643KB`) must remain untouched.
