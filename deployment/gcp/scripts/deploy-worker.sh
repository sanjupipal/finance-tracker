#!/bin/bash
set -euo pipefail

PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
REGION=asia-south1
SERVICE_NAME=finance-tracker-worker

if [ -z "$PROJECT_ID" ]; then
  echo "❌ No GCP project configured"
  exit 1
fi

if [ -z "${GIT_SHA:-}" ]; then
  GIT_SHA=$(git rev-parse --short HEAD)
fi

IMAGE="asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/worker:${GIT_SHA}"

echo "=== Deploying Worker Service to Cloud Run ==="
echo "Image: $IMAGE"
echo ""

gcloud run deploy $SERVICE_NAME \
  --image=$IMAGE \
  --region=$REGION \
  --platform=managed \
  --cpu=1 \
  --memory=1024Mi \
  --max-instances=5 \
  --min-instances=0 \
  --no-allow-unauthenticated \
  --no-ingress \
  --timeout=1800 \
  --concurrency=1 \
  --set-env-vars="SPRING_PROFILES_ACTIVE=postgresql,AI_PROVIDER=none,APP_AUTH_MODE=token"

echo "✅ Worker deployed to Cloud Run (internal only)"
