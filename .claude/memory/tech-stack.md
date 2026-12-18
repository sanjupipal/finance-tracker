# Technology Stack (Verified from Source)

> All versions below were verified directly from `build.gradle.kts`, `gradle/wrapper/gradle-wrapper.properties`, `frontend/package.json`, `Dockerfile`, `frontend/Dockerfile`, `src/main/resources/application.yml`, and local CLI checks on 2026-12-11.

## Backend

| Component | Version / Value | Source |
|---|---|---|
| Java | **17** (`VERSION_17`; local `openjdk 17.0.20.1`) | `build.gradle.kts`, `Dockerfile`, `java -version` |
| Spring Boot | **3.4.4** | `build.gradle.kts` |
| Gradle Wrapper | **8.14.5** | `gradle/wrapper/gradle-wrapper.properties` |
| Spring Dependency Mgmt | **1.1.7** | `build.gradle.kts` |
| ORM / Persistence | Spring Data JPA + Hibernate `PostgreSQLDialect` + `JdbcTemplate`; Spring Session JDBC | `Backend/build.gradle.kts`, `application.yml` |
| Database / Driver | **PostgreSQL 16** (`postgres:16-alpine`), driver `42.7.5` | `docker-compose.yml`, `Backend/build.gradle.kts` |
| Migrations | Flyway (`V1`–`V26`; `tsvector` full-text search) | `Backend/src/main/resources/db/migration/` |
| Document & Statement Parsers | Apache PDFBox **3.0.3** (`pdfbox`), Apache Commons CSV **1.12.0** (`commons-csv`) | `build.gradle.kts` |
| Validation & Mapping | Jakarta Validation + Jackson (`jackson-databind`, `jackson-datatype-jsr310`) + Lombok | `build.gradle.kts` |
| Static Analysis / Coverage | Checkstyle **10.12.5** (`checkstyle.xml`) + JaCoCo **0.8.11** | `build.gradle.kts`, `checkstyle.xml` |
| Testing | JUnit 5 (`spring-boot-starter-test`, `@DataJpaTest`, `MockMvc`, Mockito) | `build.gradle.kts`, `src/test/java/` |

## Frontend & Mobile

| Component | Version / Value | Source |
|---|---|---|
| React / React DOM | **19.3.0** | `frontend/package.json` |
| TypeScript | **5.9.3** | `frontend/package.json` |
| Vite | **8.3.2** | `frontend/package.json` |
| React Router DOM | **7.18.4** | `frontend/package.json` |
| TanStack Query | **5.102.8** | `frontend/package.json` |
| React Hook Form / Zod | **7.89.0** / **4.6.5** | `frontend/package.json` |
| Capacitor (iOS) | `@capacitor/core`, `@capacitor/ios`, `@capacitor/cli` **^8.5.3** | `frontend/package.json` |
| Node.js | **22-alpine** (Docker build); **v24.21.0** / npm **11.19.0** (local) | `frontend/Dockerfile`, `node -v` |
| Linting / Formatting / Test | ESLint **9.35.0**, Prettier **3.9.9**, Vitest **4.1.11**, JSDOM **27.0.0** | `frontend/package.json` |

## AI & External Integrations

| Integration | Details | Source |
|---|---|---|
| OpenRouter (Default LLM) | `AI_PROVIDER=openrouter` (`RestClient` to `https://openrouter.ai/api/v1`) | `OpenRouterApiClient.java`, `application.yml`, `docker-compose.yml` |
| OpenCode Server (Optional) | `AI_PROVIDER=opencode` (`opencode serve` `:4096`, `tools-enabled: false`; config in `opencode.json`) | `OpenCodeApiClient.java`, `opencode.json` |
| Deterministic Only | `AI_PROVIDER=none` | `AssistantLlm` conditional beans |
| Gmail / Google OAuth | `MailboxService`, `GmailSyncService`, `OAuthCallbackController` | `application.yml`, `MailboxController.java` |

> **Important Historical Correction:** Older documentation (`README.md`, `AGENTS.md`, `CLAUDE.md`) mentions Spring AI `1.0.0`, `ollama` / `ollama-init` Docker services, and Gradle `8.11.1`. Those are **no longer present** in `build.gradle.kts`, `docker-compose.yml`, or `gradle-wrapper.properties`.

## Companion Utilities & Scripts

- `android-sms-sync/`: Android Gradle Kotlin/Java companion project for syncing SMS messages to `/api/v1/import/android`.
- `scripts/extract_sms.py` & `scripts/android_sms_sync.py`: Python utilities for iPhone `sms.db` extraction (documented in [IOS_SMS_EXTRACTION.md](file:///home/sanju/Desktop/FNC-app/docs/IOS_SMS_EXTRACTION.md)) and Android sync.
