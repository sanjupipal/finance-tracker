#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/scripts/load-env.sh"

PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}
REGION=${GCP_REGION:-asia-south1}
INSTANCE=${GCP_DATABASE_INSTANCE:-finance-tracker-db}

if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    exit 1
fi

echo "=== Cloud SQL Backup ==="
echo "Project: $PROJECT_ID"
echo "Instance: $INSTANCE"
echo "Region: $REGION"
echo ""

# Create on-demand backup
BACKUP_ID=$(gcloud sql backups create \
    --instance=$INSTANCE \
    --description="Manual backup $(date +%Y-%m-%d-%H%M%S)" \
    --format='value(id)' 2>/dev/null || echo "")

if [ -n "$BACKUP_ID" ]; then
    echo "✅ Backup created: $BACKUP_ID"
    echo "To restore: gcloud sql backups restore --instance=$INSTANCE --backup-id=$BACKUP_ID"
else
    echo "❌ Backup creation failed"
    exit 1
fi

echo ""
echo "=== Backup Complete ==="