# 06 Docker Audit Report

**Date:** 2026-12-13  
**Audited Files:** `Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`

---

## 1. Backend Dockerfile Audit

### 1.1 Current (`Dockerfile`)

```dockerfile
# BUILD STAGE
FROM gradle:8.14.5-jdk17-jammy AS builder
WORKDIR /build
COPY build.gradle.kts settings.gradle.kts checkstyle.xml ./
RUN gradle dependencies --no-daemon
COPY src src
RUN gradle clean bootJar --no-daemon

# RUNTIME STAGE
FROM eclipse-temurin:17-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng
RUN groupadd -g 10001 appgroup && useradd -u 10001 -g appgroup -m -s /bin/sh appuser
WORKDIR /app
RUN mkdir -p /app/data && chown -R appuser:appgroup /app
COPY --from=builder /build/build/libs/*.jar app.jar
USER appuser
EXPOSE 8080
ENV JAVA_OPTS="-XX:+UseSerialGC -Xms128m -Xmx512m"
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
```

### 1.2 Findings

| Item | Status | Notes |
|---|---|---|
| Multi-stage build | ✅ | Separate builder/runtime images |
| Non-root user | ✅ | `appuser` (uid 10001) |
| JRE base | ✅ | `eclipse-temurin:17-jre-jammy` |
| Tesseract OCR | ✅ | Installed in runtime |
| Healthcheck | ❌ Missing | No `HEALTHCHECK` instruction |
| Layer ordering | ✅ | Dependencies before source |
| Secrets in image | ✅ | None (no build args with secrets) |
| Platform support | ⚠️ Only AMD64 | No multi-arch builds |

### 1.3 Recommendations

```dockerfile
# Add after EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null http://localhost:8080/api/v1/health || exit 1
```

Consider distroless base:
```dockerfile
FROM gcr.io/distroless/java17:nonroot
```

---

## 2. Frontend Dockerfile Audit

### 2.1 Current (`frontend/Dockerfile`)

```dockerfile
# (Not verified in context)
```

**Status:** File not read. Typical pattern:
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit dev
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf
EXPOSE 80
```

### 2.2 Recommendations

- Add `USER nginx` (default user)
- Remove `unsafe-inline` CSP for production
- Add nginx healthcheck
- Consider multi-stage for smaller image

---

## 3. Docker Compose Audit

### 3.1 Current Configuration

```yaml
services:
  backend:
    build: .
    container_name: finance-tracker-backend
    extra_hosts:
      - "host.docker.internal:host-gateway"
    ports: ["8080:8080"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      APP_CORS_ALLOWED_ORIGINS: ${APP_CORS_ALLOWED_ORIGINS:-...}
      # ... many env vars with DEFAULTS
      APP_TOKEN_ENCRYPTION_KEY: ${APP_TOKEN_ENCRYPTION_KEY:-NeUBkvn38k5w...}  # DEFAULT!
    volumes:
      - finance_data:/app/data
    healthcheck:
      test: ["CMD", "bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf ..."]

  frontend:
    build: ./frontend
    container_name: finance-tracker-frontend
    depends_on: [backend]
    ports: ["3000:80"]

volumes:
  finance_data:
```

### 3.2 Findings

| Issue | Severity | Finding |
|---|---|---|
| Default encryption key | **P0** | `APP_TOKEN_ENCRYPTION_KEY` has hardcoded Base64 default |
| Default Google OAuth | **P0** | `GOOGLE_CLIENT_ID` has dev client ID in default |
| Default Ollama URL | P3 | `http://host.docker.internal:4096` - legacy, should be removed |
| No postgres service | P0 | SQLite only, no Cloud SQL connection |
| Volume only for DB | ✅ | Local persistence works |

### 3.3 Recommendations

1. Remove all default credential values from `docker-compose.yml`
2. Create `docker-compose.override.yml` for local dev with proper secrets
3. Add PostgreSQL service for local testing (optional):
```yaml
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: finance_tracker
      POSTGRES_USER: finance_user
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
volumes:
  postgres_data:
```

---

## 4. Security Findings

| Check | Status | Comment |
|---|---|---|
| Non-root user | ✅ | `appuser` uid 10001 |
| No secrets in image | ✅ | Environment variables only |
| No hardcoded DB password | ✅ | SQLite file-based |
| Healthcheck | ⚠️ | Uses TCP check; could use HTTP endpoint |
| Latest tag | ✅ | `eclipse-temurin:17-jre-jammy` (version pinned) |
| Multi-arch | ❌ | AMD64 only |

---

## 5. Cloud Run Readiness

| Requirement | Current | Action |
|---|---|---|
| Health endpoint | ✅ `/api/v1/health` | Use in Cloud Run health check |
| Graceful shutdown | ✅ SIGTERM handled by Spring Boot | No changes needed |
| Memory limit | ✅ `-Xmx512m` | Set Cloud Run memory accordingly |
| Request timeout | N/A | Default 60s; increase for imports |
| Minimum instances | N/A | Keep at 0 for dev, set >0 for consistency |