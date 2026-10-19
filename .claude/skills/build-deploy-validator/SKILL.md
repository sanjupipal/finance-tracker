---
name: build-deploy-validator
description: Guidelines for validating Gradle builds, frontend builds, Docker Compose services, Ollama/OpenCode AI provider configurations, and runtime health checks.
---

# Build, Deploy & Validator

Use this skill when validating local builds, packaging JARs, testing Docker Compose orchestration, configuring LLM providers, and running health checks.

## Validation Checklist

1. **Local Build & Compilation**:
   - Backend: `./gradlew clean build` (checks build, Checkstyle compliance, tests).
   - Frontend: `cd frontend && npm run lint && npm test && npm run build`.

2. **Docker Compose Orchestration**:
   - Validate compose config: `docker compose config` and `docker compose --profile ollama config`.
   - Start stack (without Ollama): `docker compose up -d`.
   - Start full stack (with Ollama model `qwen2.5:0.5b` via `ollama-init`): `docker compose --profile ollama up -d`.
   - Configure alternate AI providers via environment variables (`AI_PROVIDER=opencode`, `AI_PROVIDER=none`).

3. **Runtime Health & API Validation**:
   - Verify Thymeleaf home: `curl -i http://localhost:8080/`
   - Verify JSON API endpoints: `curl -i http://localhost:8080/api/v1/dashboard/summary?yearMonth=2026-09`
   - Verify assistant endpoint: `curl -i -X POST http://localhost:8080/assistant/ask -H 'Content-Type: application/json' -d '{"question":"What is my summary?"}'`
   - Verify React SPA and Nginx proxying: `curl -i http://localhost:3000/` and `curl -i http://localhost:3000/api/v1/dashboard/goals`.
   - Report execution results honestly. Never claim services or tests passed without successful execution.
