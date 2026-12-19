#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/scripts/load-env.sh"

PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}
REGION=${GCP_REGION:-asia-south1}

if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    exit 1
fi

echo "=== Cloud Run Rollback ==="
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo ""

# List recent revisions
echo "Recent backend revisions:"
gcloud run revisions list finance-tracker-backend --region=$REGION --limit=5

echo ""
echo "Recent worker revisions:"
gcloud run revisions list finance-tracker-worker --region=$REGION --limit=5

echo ""
read -p "Rollback backend to previous revision? (yes/no): " CONFIRM
if [ "$CONFIRM" = "yes" ]; then
    gcloud run services update finance-tracker-backend \
        --region=$REGION \
        --rollback
    echo "✅ Backend rolled back"
fi

read -p "Rollback worker to previous revision? (yes/no): " CONFIRM
if [ "$CONFIRM" = "yes" ]; then
    gcloud run services update finance-tracker-worker \
        --region=$REGION \
        --rollback
    echo "✅ Worker rolled back"
fi

echo ""
echo "=== Rollback Complete ==="