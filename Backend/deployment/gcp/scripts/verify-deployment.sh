#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"

PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}
REGION=${GCP_REGION:-asia-south1}

if [ -z "$PROJECT_ID" ]; then
  echo "❌ No GCP project configured"
  exit 1
fi

echo "=== Deployment Verification ==="
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo ""

# 1. Backend health check
BACKEND_URL=$(gcloud run services describe finance-tracker-backend --region=$REGION --format='value(status.url)' 2>/dev/null || echo "")
if [ -n "$BACKEND_URL" ]; then
  echo "Backend URL: $BACKEND_URL"
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BACKEND_URL/api/v1/health" 2>/dev/null || echo "000")
  if [ "$HTTP_CODE" = "200" ]; then
  echo "✅ Backend health check passed (HTTP $HTTP_CODE)"
  else
  echo "⚠️ Backend health check returned HTTP $HTTP_CODE"
  fi
else
  echo "❌ Backend service not found"
fi

# 2. Frontend check
FRONTEND_URL="https://${PROJECT_ID}.web.app"
echo "Frontend URL: $FRONTEND_URL"
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$FRONTEND_URL" 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ]; then
  echo "✅ Frontend served (HTTP $HTTP_CODE)"
else
  echo "⚠️ Frontend returned HTTP $HTTP_CODE"
fi

# 3. Cloud SQL check
if gcloud sql instances describe ${GCP_DATABASE_INSTANCE:-finance-tracker-db} --format='value(state)' 2>/dev/null | grep -q "RUNNABLE"; then
  echo "✅ Cloud SQL instance is running"
else
  echo "❌ Cloud SQL instance not available"
fi

# 4. Storage bucket check
if gsutil ls gs://finance-documents-${PROJECT_ID} 2>/dev/null | grep -q .; then
  echo "✅ Storage bucket accessible"
else
  echo "⚠️ Storage bucket not found or not accessible"
fi

echo ""
echo "=== Verification Complete ==="
