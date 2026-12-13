# 13 Deployment Scripts

**Location:** `/home/sanju/Desktop/Fnc-app/deployment/gcp/`

## 1. Preflight Script (`preflight.sh`)

```bash
#!/bin/bash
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

# 7. Cloud SQL availability
if ! gcloud sql instances describe finance-tracker-db --location=asia-south1 --format='value(state)' 2>/dev/null | grep -q "RUNNABLE"; then
    echo "❌ Cloud SQL instance not available"
    exit 1
fi
echo "✅ Cloud SQL available"

# 8. Storage bucket
if ! gsutil ls gs://finance-documents-${PROJECT_ID} 2>/dev/null | grep -q .; then
    echo "❌ Storage bucket not found"
    exit 1
fi
echo "✅ Storage bucket available"

echo ""
echo "=== Preflight PASSED ==="
```

---

## 2. Build and Push Script (`build-and-push.sh`)

```bash
#!/bin/bash
set -euo pipefail

SERVICE=$1
TAG=$2

echo "=== Building $SERVICE image ==="

if [ "$SERVICE" = "backend" ]; then
    DOCKERFILE=Dockerfile
    BUILD_CONTEXT=.
    IMAGE_NAME="asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/${SERVICE}"
elif [ "$SERVICE" = "worker" ]; then
    DOCKERFILE=deployment/docker/worker.Dockerfile
    BUILD_CONTEXT=./deployment/docker
    IMAGE_NAME="asia-south1-docker.pkg.dev/${PROJECT_ID}/finance-tracker-docker/${SERVICE}"
else
    echo "❌ Unknown service: $SERVICE"
    exit 1
fi

docker build -t $IMAGE_NAME:$TAG $DOCKERFILE --build-arg GIT_SHA=$TAG - <<EOF
FROM gradle:8.14.5-jdk17-jammy AS builder
WORKDIR /build
COPY build.gradle.kts settings.gradle.kts checkstyle.xml ./
RUN gradle dependencies --no-daemon
COPY src src
RUN gradle clean bootJar --no-daemon

FROM eclipse-temurin:17-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng
RUN groupadd -g 10001 appgroup && useradd -u 10001 -g appgroup -m -s /bin/sh appuser
WORKDIR /app
RUN mkdir -p /app/data && chown -R appuser:appgroup /app
COPY --from=builder /build/build/libs/*.jar app.jar
USER appuser
EXPOSE 8080
ENV JAVA_OPTS="-XX:+UseSerialGC -Xms128m -Xmx512m"
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
EOF

echo "✅ Built $SERVICE image: $IMAGE_NAME:$TAG"
echo "✅ Pushing $SERVICE image: $IMAGE_NAME:$TAG"
docker push $IMAGE_NAME:$TAG
echo "✅ $SERVICE image pushed"
```

---

## 3. Deploy Backend Script (`deploy-backend.sh`)

```bash
#!/bin/bash
set -euo pipefail

PROJECT_ID=$(gcloud config get-value project)
REGION=asia-south1
SERVICE_NAME=finance-tracker-backend
GIT_SHA=$(./build-and-push.sh backend $GIT_SHA)

echo "=== Deploying backend service ==="

gcloud run deploy $SERVICE_NAME \
    --region=$REGION \
    --platform=managed \
    --cpu=2 \
    --memory=1024Mi \
    --max-instances=10 \
    --min-instances=0 \
    --no-allow-unauthenticated \
    --set-env-vars=SPRING_PROFILES_ACTIVE=postgresql,\
    AI_PROVIDER=none,\
    APP_AUTH_MODE=token,\
    APP_API_TOKEN=${APP_API_TOKEN_SECRET_MANAGER},\
    SPRING_DATASOURCE_URL=jdbc:postgresql:///${PROJECT_ID}.asia-south1.cloudsql.internal.com/finance_tracker_ai?cloudSqlInstance=${PROJECT_ID}:asia-south1:finance-tracker-db\

echo "✅ Backend deployed to Cloud Run"
```

---

## 4. Deploy Worker Script (`deploy-worker.sh`)

```bash
#!/bin/bash
set -euo pipefail

PROJECT_ID=$(gcloud config get-value project)
REGION=asia-south1
SERVICE_NAME=finance-tracker-worker
GIT_SHA=$(./build-and-push.sh worker $GIT_SHA)

echo "=== Deploying worker service ==="

gcloud run deploy $SERVICE_NAME \
    --region=$REGION \
    --platform=managed \
    --cpu=1 \
    --memory=1024Mi \
    --max-instances=5 \
    --min-instances=0 \
    --no-allow-unauthenticated \
    --set-env-vars=APP_AUTH_MODE=token,\
    SPRING_DATASOURCE_URL=jdbc:postgresql:///${PROJECT_ID}.asia-south1.cloudsql.internal.com/finance_tracker_ai?cloudSqlInstance=${PROJECT_ID}:asia-south1:finance-tracker-db\
    &nbsp;_hostname=/${PROJECT_ID}.${asia-south1}.cloudsqlinternal.com/&nbsp;/&nbsp;databaseName=finance_tracker_ai
```

---

## 4. Firebase Deployment Script (`deploy-frontend.sh`)

```bash
#!/bin/bash
set -euo pipefail

echo "=== Deploying frontend to Firebase Hosting ==="

firebase deploy --only hosting

echo "✅ Frontend deployed to Firebase Hosting"
```

---

## 5. Cloud Tasks Queue Creation Scripts

```bash
#!/bin/bash
# Create import queue
gcloud tasks queues create import-tasks \
    --region=asia-south1 \
    --max-dispatches-per-second=10 \
    --max-concurrent-dispatches=5 \
    --message-retention-duration=2h

# Create Gmail sync queue
gcloud tasks queues create gmail-sync-tasks \
    --region=asia-south1 \
    --max-dispatches-per-second=5 \
    --max-concurrent-dispatches=3 \
    --message-retention-duration=24h
```

---

## 6. Cloud Scheduler Jobs

```bash
# Daily backup at 2 AM IST
gcloud scheduler jobs create http daily-backup \
    --region=asia-south1 \
    --schedule="0 2 * * *" \
    --uri="https://finance-tracker-backend-abc123.run.app/api/v1/backup" \
    --http-method=POST \
    --oidc-service-account-email=finance-tracker-backend@${PROJECT_ID}.iam.gserviceaccount.com

# Weekly reconciliation every Sunday at 3 AM
gcloud scheduler jobs create http weekly-reconciliation \
    --region=asia-south1 \
    --schedule="0 3 * * 0" \
    --uri="https://finance-tracker-backend-abc123.run.app/api/v1/reconcile" \
    --http-method=POST \
    --oidc-service-account-email=finance-tracker-worker@${PROJECT_ID}.iam.gserviceaccount.com

# Monthly subscription scan on 1st of month at 4 AM
gcloud scheduler jobs create http monthly-subscription-scan \
    --region=asia-south1 \
    --schedule="0 4 1 * *" \
    --uri="https://finance-tracker-backend-abc123.run.app/api/v1/subscription-scan" \
    --http-method=POST \
    --oidc-service-account-email=finance-tracker-worker@${PROJECT_ID}.iam.gserviceaccount.com
```

---

## 7. Verification Scripts

```bash
#!/bin/bash
# health-check.sh

echo "=== Backend Health Check ==="
curl -s -o /dev/null -w "%{http_code}" https://finance-tracker-backend-abc123.run.app/api/v1/health

echo "=== Frontend Smoke Test ==="
curl -s -o /dev/null -w "%{http_code}" https://<PROJECT>.web.app

echo "=== Storage Access Test ==="
curl -s -o /dev/null -w "%{http_code}" https://storage.googleapis.com/finance-documents-${PROJECT_ID}/test.txt

echo "✅ All smoke tests completed"
```

---

## 7. Deployment Flow Summary

```mermaid
graph LR
    A[Preflight Validation] --> B[Run Backend Tests]
    A --> C[Run Frontend Tests]
    B --> D[Build & Push Backend Image]
    C --> E[Build & Push Frontend Image]
    D --> F[Deploy Backend to Cloud Run]
    E --> F
    F --> G[Deploy Worker Service]
    G --> H[Deploy Firebase Hosting]
    H --> I[Configure Cloud Tasks]
    I --> J[Configure Cloud Scheduler]
    J --> K[Run Smoke Tests]
    K --> L[Generate Deployment Report]
```

**Note:** All scripts require `gcloud` authentication and proper IAM permissions.