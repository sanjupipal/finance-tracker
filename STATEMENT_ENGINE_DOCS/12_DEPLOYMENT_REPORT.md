# 12. Deployment Report

## Docker Compose Build & Live Verification
- **Command**: `docker compose up -d --build` -> exited `0` (Duration: `2m43s`).
- **Images & Services**:
  - `finance-tracker-backend` (`fnc-app-backend`, `:8080`): `Up` and `healthy`
  - `finance-tracker-frontend` (`fnc-app-frontend`, `:3000 -> 80`): `Up` and `healthy`
- **Database Migration Applied Live**:
  - Flyway log confirmed: `Migrating schema "main" to version "18 - statement ingestion engine"` -> `Successfully applied 1 migration to schema "main", now at version v18 (execution time 00:00.037s)`.
  - `Started FinanceTrackerApplication in 11.116 seconds`, zero startup or Hibernate validation errors.
- **Container OCR Verification**:
  - `docker exec finance-tracker-backend tesseract --version` returned `tesseract 4.1.1` / `leptonica-1.82.0`.
- **Live HTTP Endpoint Smoke Test (via Nginx `:3000`)**:
  - `POST http://localhost:3000/api/v1/statements/upload` (`smoke_hdfc.csv`): returned HTTP `201`, `detectedBank = HDFC Bank`, `validationStatus = PASSED`, `rows = 1`.
  - `DELETE http://localhost:3000/api/v1/statements/{id}`: returned HTTP `204` (synthetic smoke record removed cleanly).
  - `GET http://localhost:3000/`: returned HTTP `200`.
