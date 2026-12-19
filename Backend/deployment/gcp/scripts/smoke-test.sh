#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"

PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}
REGION=${GCP_REGION:-asia-south1}

if [ -z "$PROJECT_ID" ]; then
  echo "❌ No GCP project configured"
  exit 1
fi

BACKEND_URL=$(gcloud run services describe finance-tracker-backend --region=$REGION --format='value(status.url)' 2>/dev/null || echo "")

if [ -z "$BACKEND_URL" ]; then
  echo "❌ Backend URL not found"
  exit 1
fi

echo "=== Smoke Tests (Unauthenticated where allowed) ==="
echo "Backend: $BACKEND_URL"

# 1. Root
curl -s -o /dev/null -w "Root HTTP: %{http_code}\n" "$BACKEND_URL/" || true

# 2. Health
curl -s -o /dev/null -w "Health HTTP: %{http_code}\n" "$BACKEND_URL/api/v1/health" || true

echo "=== Smoke Tests Complete ==="