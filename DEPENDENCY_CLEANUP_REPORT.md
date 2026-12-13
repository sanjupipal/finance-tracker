# Dependency & Configuration Cleanup Report

**Date:** 2026-12-12  

---

## 1. Gradle Build Cleanup ([build.gradle.kts](file:///home/sanju/Desktop/Fnc-app/build.gradle.kts))

| Item Removed / Cleaned | Rationale |
|---|---|
| `maven("https://repo.spring.io/milestone")` | Obsolete repo from previously removed Spring AI dependency |
| `maven("https://repo.spring.io/snapshot")` | Obsolete repo from previously removed Spring AI dependency |
| `org.springframework.boot:spring-boot-starter-thymeleaf` | SSR HTML UI fully retired in favor of React SPA; eliminates template engine overhead |
| `com.fasterxml.jackson.core:jackson-databind` & `jackson-datatype-jsr310` explicit entries | Already managed and pulled transitively by `spring-boot-starter-web` |
| `runtimeOnly("org.springframework.boot:spring-boot-configuration-processor")` | Unused compile-time annotation processor mis-scoped as `runtimeOnly` |

---

## 2. Frontend npm Dependency Cleanup ([package.json](file:///home/sanju/Desktop/Fnc-app/frontend/package.json))

Uninstalled via `npm uninstall --offline @capacitor/core @capacitor/ios @capacitor/cli` (**83 packages removed, 0 vulnerabilities remaining**):
- `@capacitor/core` (`^8.5.3`) — zero imports anywhere in `frontend/src`
- `@capacitor/ios` (`^8.5.3`) — zero native iOS project or imports
- `@capacitor/cli` (`^8.5.3`, devDependency) — zero scripts or configs using Capacitor CLI

---

## 3. Configuration & Docker Cleanup

- **[application.yml](file:///home/sanju/Desktop/Fnc-app/src/main/resources/application.yml):** Removed unused `spring.thymeleaf` section; explicitly declared `app.mailbox.google.query` with `${GOOGLE_MAILBOX_QUERY:...}` env override.
- **[application-docker.yml](file:///home/sanju/Desktop/Fnc-app/src/main/resources/application-docker.yml):** Eliminated ~54 duplicated lines already inherited from `application.yml`, leaving only genuine `docker` profile overrides (`spring.datasource.url`, `app.ai.opencode.base-url`, `app.cors.allowed-origins`).
- **[docker-compose.yml](file:///home/sanju/Desktop/Fnc-app/docker-compose.yml):** Removed unused `networks: finance-network:` declaration.
- **[Dockerfile](file:///home/sanju/Desktop/Fnc-app/Dockerfile):** Uses `gradle:8.14.5-jdk17-jammy` in the builder stage with cached dependency layer (`RUN gradle dependencies --no-daemon`) before `COPY src src`, preventing wrapper timeouts inside Docker builds.
- **[.gitignore](file:///home/sanju/Desktop/Fnc-app/.gitignore) & [.dockerignore](file:///home/sanju/Desktop/Fnc-app/.dockerignore):** Excluded `.backups/` so database backup snapshots never enter git or Docker build contexts.
