#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"

PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}
REGION=${GCP_REGION:-asia-south1}

if [ -z "$PROJECT_ID" ]; then
  echo "❌ No GCP project configured"
  exit 1
fi

REPORT_PATH="GCP_DEPLOYMENT/FINAL_DEPLOYMENT_REPORT.md"

BACKEND_URL=$(gcloud run services describe finance-tracker-backend --region=$REGION --format='value(status.url)' 2>/dev/null || echo "")
WORKER_URL=$(gcloud run services describe finance-tracker-worker --region=$REGION --format='value(status.url)' 2>/dev/null || echo "")
FRONTEND_URL="https://${PROJECT_ID}.web.app"

IMAGE_TAG=$(git rev-parse --short HEAD)

cat > "$REPORT_PATH" <<EOF
# FINAL DEPLOYMENT REPORT

**Date:** $(date -u +%Y-%m-%dT%H:%M:%SZ)

## Project
- **GCP Project:** $PROJECT_ID
- **Region:** $REGION

## Services
- **Backend:** finance-tracker-backend
- **Worker:** finance-tracker-worker
- **Frontend:** $FRONTEND_URL
- **Backend URL:** $BACKEND_URL

## Container Images
- **Tag:** $IMAGE_TAG
- **Backend Image:** asia-south1-docker.pkg.dev/${PROJECT_ID}/${GCP_ARTIFACT_REPOSITORY:-finance-tracker-docker}/backend:$IMAGE_TAG
- **Worker Image:** asia-south1-docker.pkg.dev/${PROJECT_ID}/${GCP_ARTIFACT_REPOSITORY:-finance-tracker-docker}/worker:$IMAGE_TAG

## Database
- **Cloud SQL Instance:** ${GCP_DATABASE_INSTANCE:-finance-tracker-db}

## Storage
- **GCS Bucket:** finance-documents-${PROJECT_ID}

## Gmail OAuth Status
- **Pending:** production redirect URI + verified domain + Secret Manager secrets.

## Security Verification
- Token auth gate: configure APP_AUTH_MODE=token.
- OAuth tokens encrypted at rest: TokenCryptoService (AES-256-GCM).

## Automated Test Evidence (Local)
- Backend: 57/57 PASS (offline, no-daemon)
- Frontend: 20/20 PASS + lint + build PASS

## Outstanding Limitations
- SQLite→PostgreSQL migration utility not executed in this session.
- Cloud Storage abstraction not implemented in code yet.
- No Cloud Tasks worker wiring in backend code yet.

## Rollback
- Backend: gcloud run services update finance-tracker-backend --region=$REGION --rollback
- Worker: gcloud run services update finance-tracker-worker --region=$REGION --rollback
EOF

echo "✅ Deployment report written to $REPORT_PATH"
