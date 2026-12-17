#!/bin/bash
set -euo pipefail

echo "=== GCP Preflight Validation ==="

# 1. GCP authentication
if ! gcloud auth list --filter=status:ACTIVE --format='value(account)' | grep -q .; then
    echo "❌ No active GCP authentication"
    echo "Run: gcloud auth login"
    exit 1
fi
echo "✅ GCP authenticated"

# 2. Active project
PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    echo "Run: gcloud config set project <PROJECT_ID>"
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

# 5. Artifact Registry repository exists
if ! gcloud artifacts repositories list --location=asia-south1 --filter="repository:finance-tracker-docker" --format='value(name)' | grep -q .; then
    echo "❌ Artifact Registry repository not found"
    echo "Run: gcloud artifacts repositories create finance-tracker-docker --location=asia-south1"
    exit 1
fi
echo "✅ Artifact Registry available"

# 6. Cloud SQL instance availability
if ! gcloud sql instances describe finance-tracker-db --location=asia-south1 --format='value(state)' 2>/dev/null | grep -q "RUNNABLE"; then
    echo "❌ Cloud SQL instance not available"
    exit 1
fi
echo "✅ Cloud SQL available"

# 7. Storage bucket exists
if ! gsutil ls gs://finance-documents-${PROJECT_ID} 2>/dev/null | grep -q .; then
    echo "❌ Storage bucket not found"
    exit 1
fi
echo "✅ Storage bucket available"

echo ""
echo "=== Preflight PASSED ==="