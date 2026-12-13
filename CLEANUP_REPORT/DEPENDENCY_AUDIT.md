# Dependency & Configuration Audit — Phase 1

**Scope:** `build.gradle.kts`, `gradle/`, `frontend/package.json`, `application.yml`, `application-docker.yml`, `Dockerfile`, `docker-compose.yml`, and root configs.

---

## 1. Backend Gradle Dependencies (`build.gradle.kts`)

| Declaration | Issue | Classification | Recommendation |
|---|---|---|---|
| `maven("https://repo.spring.io/milestone")` (`L19`) | Leftover from removed Spring AI dependency; unused | **REMOVE** | Remove milestone repo |
| `maven("https://repo.spring.io/snapshot")` (`L20`) | Leftover from removed Spring AI dependency; unused | **REMOVE** | Remove snapshot repo |
| `runtimeOnly("org.springframework.boot:spring-boot-configuration-processor")` (`L37`) | Annotation processor mistakenly scoped as `runtimeOnly`; project has zero `@ConfigurationProperties` classes | **REMOVE** | Remove redundant line |
| Explicit `jackson-databind` (`L33`) & `jackson-datatype-jsr310` (`L34`) | Already managed and pulled transitively by `spring-boot-starter-web` | **OPTIMIZE / KEEP** | Can remove redundant declarations or keep explicit; `boot-starter-web` provides exact managed versions |
| `spring-boot-starter-thymeleaf` (`L25`) | Active only while SSR HTML templates exist | **EVALUATE / REMOVE WITH SSR** | Remove ONLY if Thymeleaf templates & SSR controllers are retired cleanly |
| Core runtime/test dependencies (`boot-starter-web`, `data-jpa`, `hibernate-community-dialects`, `validation`, `sqlite-jdbc:3.45.1.0`, `flyway-core`, `pdfbox:3.0.3`, `commons-csv:1.12.0`, `lombok`, `boot-starter-test`) | Actively used and compatible with Java 17 & Spring Boot 3.4.4 | **KEEP** | Retain exact compatible versions |

---

## 2. Frontend npm Dependencies (`frontend/package.json`)

Verified by full-repo import scanning across `frontend/src/**`, `frontend/tests/**`, configs, and scripts:

| Package | Version | Classification | Evidence |
|---|---|---|---|
| `@capacitor/core` | `^8.5.3` | **REMOVE** | Zero imports anywhere in `frontend/`; `sms-import.ts` only checks `(window as any).Capacitor` dynamically if present |
| `@capacitor/ios` | `^8.5.3` | **REMOVE** | Zero imports; no `ios/` native project or `capacitor.config.*` exists |
| `@capacitor/cli` | `^8.5.3` (dev) | **REMOVE** | Zero scripts or configs use Capacitor CLI |
| `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `react-hook-form`, `zod` | Core UI stack | **KEEP** | Actively used (`zod` used in forms; TypeScript `@types/*`, `vite`, `vitest`, `eslint`, `prettier`, `jsdom` actively used) |

---

## 3. Configuration & Docker Audit

| File & Key | Issue | Classification | Recommendation |
|---|---|---|---|
| `application-docker.yml` (`L1-64`) | Duplicates ~90% of `application.yml` (`datasource.driver-class-name`, `hikari`, `jpa`, `flyway`, `app.*`, `logging.*`) instead of relying on Spring Boot profile override merging | **OPTIMIZE** | Trim `application-docker.yml` to ONLY Docker-specific overrides (`spring.datasource.url`, `app.ai.opencode.base-url`, `app.cors.allowed-origins`) |
| `app.mailbox.google.query` | Consumed via `@Value` in `MailboxService.java:51` but undocumented in `application.yml` | **OPTIMIZE** | Declare explicitly in `application.yml` with env override `${GOOGLE_MAILBOX_QUERY:...}` |
| `docker-compose.yml:76-78` (`networks: finance-network`) | Declared at bottom of file, attached to neither `backend` nor `frontend` | **REMOVE** | Remove unused `finance-network` block (services run cleanly on default Compose network) |
| `Dockerfile` (`L5-16`) | Fixed in prior step (`gradle:8.14.5-jdk17-jammy` builder + cached dependency layer + `eclipse-temurin:17-jre-jammy` runtime) | **KEEP** | Verified building and running cleanly |
| `ApiTokenAuthFilter.java:76` | Exemptions include `/actuator/health`, though `spring-boot-starter-actuator` is not on classpath; `APP_API_TOKEN` blank returns `response.sendError(503)` instead of JSON | **OPTIMIZE** | Keep `/api/v1/health`, normalize blank-token `503` error as JSON |
| `SecurityHeadersFilter.java:32-41` | `Cache-Control: no-store` omits `/transactions`, `/review`, `/investments`, `/goals`, `/import`; `X-Frame-Options` (`SAMEORIGIN`) differs from Nginx (`DENY`) | **OPTIMIZE** | Align security headers consistently |
| Stale Ollama refs (`AGENTS.md`, `AssistantLlm.java:6`, `opencode.json`) | Document `ollama` when runtime uses `openrouter` (`OpenRouterApiClient`) / `opencode` / `none` | **DOC UPDATE** | Update docstrings / `CLEANUP_REPORT` accurately |
