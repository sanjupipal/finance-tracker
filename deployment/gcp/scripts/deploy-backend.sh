#!/bin/bash
set -euo pipefail

PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
REGION=asia-south1
SERVICE_NAME=finance-tracker-backend

if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    exit 1
fi

echo "=== Deploying Backend Service to Cloud Run ==="
echo "Project: $PROJECT_ID"
echo "Service: $SERVICE_NAME"
echo "Region: $REGION"
echo ""

# Get latest image tag (must be specified via GIT_SHA)
if [ -z "${GIT_SHA:-}" ]; then
    GIT_SHA=$(git rev-parse --short HEAD)
fi

IMAGE="asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/backend:${GIT_SHA}"

echo "Deploying image: $IMAGE"
echo ""

gcloud run deploy $SERVICE_NAME \
    --image=$IMAGE \
    --region=$REGION \
    --platform=managed \
    --cpu=2 \
    --memory=1024Mi \
    --max-instances=10 \
    --min-instances=0 \
    --no-allow-unauthenticated \
    --timeout=300 \
    --concurrency=80 \
    --set-env-vars="SPRING_PROFILES_ACTIVE=postgresql,AI_PROVIDER=none,APP_AUTH_MODE=token"

echo ""
echo "✅ Backend deployed to Cloud Run"
echo "Service URL: https://$SERVICE_NAME-*.run.app"