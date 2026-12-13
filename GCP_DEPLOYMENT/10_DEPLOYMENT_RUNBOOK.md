# 10 Deployment Runbook

**Version:** 1.0  
**Date:** 2026-12-13  
**Owner:** DevOps Engineer

---

## 1. Prerequisites Checklist

### 1.1 Local Environment

| Tool | Required Version | Check |
|---|---|---|
| `gcloud` CLI | `>= 460.0.0` | Verify: `gcloud version` |
| `firebase` CLI | `>= 13.0.0` | Verify: `firebase version` |
| `docker` | `>= 26.0.0` | Verify: `docker version` |
| `docker compose` | `>= v2.24.0` | Verify: `docker compose version` |
| `kubectl` | Optional | For Cloud SQL Proxy |
| `nc` (netcat) | For healthcheck | Available in sandbox |

### 1.2 Cloud Resources Created

- [ ] Artifact Registry repository `finance-tracker-docker`
- [ ] Cloud SQL PostgreSQL instance
- [ ] Cloud Storage bucket `finance-documents-<PROJECT_ID>`
- [ ] Secret Manager secrets (6 secrets)
- [ ] Service accounts with IAM
- [ ] Firebase project

### 1.3 Code Prerequisites

- [ ] All `.env` secrets from `.env.example` populated
- [ ] `APP_AUTH_MODE=token` (or production fails)
- [ ] `APP_API_TOKEN` set
- [ ] Database migration to PostgreSQL completed
- [ ] Storage abstraction deployed

---

## 2. Deployment Commands

### 2.1 Preflight Validation

```bash
#!/bin/bash
# ./deployment/gcp/scripts/preflight.sh

set -euo pipefail

echo "=== GCP Preflight Validation ==="

# 1. GCP authentication
if ! gcloud auth list --filter=status:ACTIVE --format='value(account)' | grep -q .; then
    echo "❌ No active GCP authentication"
    exit 1
fi
echo "✅ GCP authenticated"

# 2. Active project
PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    exit 1
fi
echo "✅ Project: $PROJECT_ID"

# 3. Required APIs enabled
REQUIRED_APIS=("run.googleapis.com" "sqladmin.googleapis.com" "storage.googleapis.com" 
               "secretmanager.googleapis.com" "cloudbuild.googleapis.com" "cloudtasks.googleapis.com"
               "cloudscheduler.googleapis.com" "firebase.googleapis.com")
for api in "${REQUIRED_APIS[@]}"; do
    if ! gcloud services list --enabled --filter="name:$api" --format='value(name)' | grep -q "$api"; then
        echo "⚠️ API not enabled: $api"
    else
        echo "✅ API enabled: $api"
    fi
done

# 4. Project billing check
BILLING=$(gcloud billing projects describe $PROJECT_ID --format='value(billingEnabled)' 2>/dev/null || echo "unknown")
if [ "$BILLING" != "True" ]; then
    echo "⚠️ Project billing not enabled"
fi

# 5. Artifact Registry
if ! gcloud artifacts repositories list --location=asia-south1 --filter="repository:finance-tracker-docker" --format='value(name)' | grep -q .; then
    echo "❌ Artifact Registry repository not found"
    exit 1
fi
echo "✅ Artifact Registry available"

# 6. Cloud SQL availability
if ! gcloud sql instances describe finance-tracker-db --location=asia-south1 --format='value(state)' 2>/dev/null | grep -q "RUNNABLE"; then
    echo "❌ Cloud SQL instance not available"
    exit 1
fi
echo "✅ Cloud SQL available"

# 7. Storage bucket
if ! gsutil ls gs://finance-documents-${PROJECT_ID} 2>/dev/null | grep -q .; then
    echo "❌ Storage bucket not found"
    exit 1
fi
echo "✅ Storage bucket available"

echo ""
echo "=== Preflight PASSED ==="
```

---

### 2.2 Backend Tests

```bash
# Run from project root
rm -f ':memory:?cache=shared'
./gradlew clean test --offline --no-daemon

# Or just Checkstyle + unit tests (faster)
./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon
```

---

### 2.3 Frontend Tests

```bash
cd frontend
npm ci
npm run lint
npm test
npm run build
cd ..
```

---

### 2.4 Docker Build & Push

```bash
# Build backend
docker build -t asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/backend:$GIT_SHA .

# Push backend
docker push asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/backend:$GIT_SHA

# Build worker
docker build -t asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/worker:$GIT_SHA -f deployment/docker/worker.Dockerfile .

# Push worker
docker push asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/worker:$GIT_SHA
```

---

### 2.5 Cloud Run Deployment

```bash
# Deploy backend service
gcloud run deploy finance-tracker-backend \
    --image=asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/backend:$GIT_SHA \
    --region=asia-south1 \
    --platform=managed \
    --cpu=2 \
    --memory=1024Mi \
    --max-instances=10 \
    --min-instances=0 \
    --no-allow-unauthenticated  # then add auth separately \
    --set-env-vars=SPRING_PROFILES_ACTIVE=postgresql,\
    AI_PROVIDER=none,\
    APP_AUTH_MODE=token,\
    APP_API_TOKEN=${APP_API_TOKEN_SECRET_MANAGER},\
    SPRING_DATASOURCE_URL=jdbc:postgresql:///finance_tracker_ai?cloudSqlInstance=${PROJECT_ID}:asia-south1:finance-tracker-db\
    &nbsp;_hostname=/${PROJECT_ID}.${asia-south1}.cloudsqlinternal.com&nbsp;/&nbsp;databaseName=finance_tracker_ai

# Deploy worker service
gcloud run deploy finance-tracker-worker \
    --image=asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/worker:$GIT_SHA \
    --region=asia-south1 \
    --platform=managed \
    --cpu=1 \
    --memory=1024Mi \
    --max-instances=5 \
    --min-instances=0 \
    --no-allow-unauthenticated \
    --set-env-vars=APP_AUTH_MODE=token,\
    SPRING_DATASOURCE_URL=jdbc:postgresql:///finance_tracker_ai?cloudSqlInstance=${PROJECT_ID}:asia-south1:finance-tracker-db\
    &nbsp;_hostname=/${PROJECT_ID}.${asia-south1}.cloudsqlinternal.com&nbsp;/&nbsp;databaseName=finance_tracker_ai
```

---

### 2.6 Firebase Hosting

```bash
# Initialize Firebase (if not already)
firebase init hosting

# Build and deploy
firebase deploy --only hosting

# Set rewrites in firebase.json (auto-generated or manual):
{
  "hosting": {
    "public": "frontend/dist",
    "rewrites": [
      {
        "source": "/api/**",
        "run": {
          "serviceId": "finance-tracker-backend",
          "region": "asia-south1"
        }
      },
      {
        "source": "/assistant/**",
        "run": {
          "serviceId": "finance-tracker-backend",
          "region": "asia-south1"
        }
      }
    ],
    "trailingSlash": "always",
    "singlePageApplication": true
  }
}
```

---

### 2.7 Cloud Tasks Configuration

```bash
# Create queues
gcloud tasks queues create import-tasks \
    --region=asia-south1 \
    --max-dispatches-per-second=10 \
    --max-concurrent-dispatches=5

gcloud tasks queues create gmail-sync-tasks \
    --region=asia-south1 \
    --max-dispatches-per-second=5 \
    --max-concurrent-dispatches=3
```

---

### 2.8 Cloud Scheduler

```bash
# Daily backup job
gcloud scheduler jobs create http daily-backup \
    --region=asia-south1 \
    --schedule="0 2 * * *" \
    --uri="https://finance-tracker-backend-abc123.run.app/api/v1/backup" \
    --http-method=POST \
    --oidc-service-account-email=finance-tracker-backend@${PROJECT_ID}.iam.gserviceaccount.com
```

---

## 3. Versioning & Image Tagging

### 3.1 Git SHA Tagging

```bash
# Derive from git
GIT_SHA=$(git rev-parse --short HEAD)

# Or release tag from git
RELEASE_TAG=v1.0.0
docker build -t backend:$RELEASE_TAG .
docker push backend:$RELEASE_TAG
```

### 3.2 Never `latest`

```bash
# Wrong: docker tag backend:latest
# Correct: always use SHA or release tag
docker tag backend backend:$GIT_SHA
docker push backend:$GIT_SHA
```

---

## 4. Step-by-Step Deployment Workflow

```bash
# 1. Validate environment
./deployment/gcp/scripts/preflight.sh

# 2. Run backend tests
rm -f ':memory:?cache=shared'
./gradlew clean test --offline --no-daemon

# 3. Run frontend tests
cd frontend && npm ci && npm run lint && npm test && npm run build && cd ..

# 4. Build and push Docker images
./deployment/gcp/scripts/build-and-push.sh --service backend --tag $GIT_SHA
./deployment/gcp/scripts/build-and-push.sh --service worker --tag $GIT_SHA

# 5. Deploy backend to Cloud Run
./deployment/gcp/scripts/deploy-backend.sh

# 6. Deploy worker to Cloud Run
./deployment/gcp/scripts/deploy-worker.sh

# 7. Firebase deployment
firebase deploy --only hosting

# 8. Health verification
./deployment/gcp/scripts/verify-deployment.sh

# 9. Smoke test
./deployment/gcp/scripts/smoke-test.sh

# 10. Generate deployment report
./deployment/gcp/scripts/deploy-report.sh
```

---

## 5. Feature Flags

| Flag | Default | Effect |
|---|---|---|
| `AI_PROVIDER` | `none` | Deterministic mode |
| `APP_AUTH_MODE` | `none` → `token` | Switch auth on |
| `SPRING_PROFILES_ACTIVE` | `sqlite` | DB profile |
| `APP_CORS_ALLOWED_ORIGINS` | `localhost` | CORS origins |

---

## 6. Rollback Procedure

### 6.1 Cloud Run Rollback

```bash
# List revisions
gcloud run revisions list finance-tracker-backend --region=asia-south1

# Rollback to previous
gcloud run services update finance-tracker-backend \
    --region=asia-south1 \
    --rollback
```

### 6.2 Frontend Rollback

```bash
# Deploy previous version
git checkout <previous-sha>
npm run build
firebase deploy --only hosting
```

### 6.3 Database Rollback

- Never auto-reverse Flyway migrations
- Restore Cloud SQL from backup
- Use `gcloud sql backups restore`

---

## 7. Verification Checklist After Deployment

| Item | Expected |
|---|---|
| Backend `/api/v1/health` | `200 UP` + `db UP` |
| Firebase domain loads | SPA served |
| `/api/v1/` endpoints | 401 without token if `APP_AUTH_MODE=token` |
| `/api/v1/health` | Visible and accurate |
| Gmail OAuth callback | HTTPS with verified domain |
| Storage bucket accessible | No 403 errors |
| Cloud Tasks functional | Jobs enqueue and process |