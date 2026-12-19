#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/scripts/load-env.sh"

PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}
REGION=${GCP_REGION:-asia-south1}
INSTANCE=${GCP_DATABASE_INSTANCE:-finance-tracker-db}
BACKUP_ID=$1

if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    exit 1
fi

if [ -z "$BACKUP_ID" ]; then
    echo "❌ Missing backup ID"
    echo "Usage: $0 <backup-id>"
    echo "List backups: gcloud sql backups list --instance=$INSTANCE"
    exit 1
fi

echo "=== Cloud SQL Restore ==="
echo "Project: $PROJECT_ID"
echo "Instance: $INSTANCE"
echo "Backup ID: $BACKUP_ID"
echo ""

# Confirm restore
read -p "This will overwrite the current database. Continue? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
    echo "Restore cancelled"
    exit 0
fi

# Restore from backup
gcloud sql backups restore \
    --instance=$INSTANCE \
    --backup-id=$BACKUP_ID \
    --quiet

echo ""
echo "=== Restore Complete ==="
echo "Instance $INSTANCE restored from backup $BACKUP_ID"