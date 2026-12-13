
#!/usr/bin/env bash
set -Eeuo pipefail

# Existing production configuration
PROJECT_ID="trackapp-267319"
REGION="asia-south1"
SERVICE="finance-backend"
AR_REPOSITORY="finance-app"
IMAGE_NAME="backend"
REGISTRY="asia-south1-docker.pkg.dev"

echo "=========================================="
echo " Finance Tracker - Safe Backend Redeploy"
echo "=========================================="

# Verify project directory
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

# Verify required tools
for cmd in gcloud docker git curl; do
    command -v "$cmd" >/dev/null 2>&1 || {
        echo "ERROR: $cmd is not installed."
        exit 1
    }
done

# Verify authentication
gcloud auth print-access-token >/dev/null

ACTIVE_PROJECT="$(gcloud config get-value project 2>/dev/null)"
if [[ "$ACTIVE_PROJECT" != "$PROJECT_ID" ]]; then
    echo "ERROR: Active project is $ACTIVE_PROJECT"
    echo "Expected project: $PROJECT_ID"
    exit 1
fi

docker info >/dev/null

# Verify existing Cloud Run service
gcloud run services describe "$SERVICE" \
    --project="$PROJECT_ID" \
    --region="$REGION" >/dev/null

# Verify existing Artifact Registry repository
gcloud artifacts repositories describe "$AR_REPOSITORY" \
    --project="$PROJECT_ID" \
    --location="$REGION" >/dev/null

# Capture existing deployed image for rollback
PREVIOUS_IMAGE="$(gcloud run services describe "$SERVICE" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --format='value(spec.template.spec.containers[0].image)')"

if [[ -z "$PREVIOUS_IMAGE" ]]; then
    echo "ERROR: Could not determine existing deployed image."
    exit 1
fi

# Unique image tag
GIT_SHA="$(git rev-parse --short=12 HEAD)"
BUILD_TIME="$(date -u +%Y%m%d%H%M%S)"
TAG="${GIT_SHA}-${BUILD_TIME}"

IMAGE="${REGISTRY}/${PROJECT_ID}/${AR_REPOSITORY}/${IMAGE_NAME}:${TAG}"

echo ""
echo "Project:          $PROJECT_ID"
echo "Region:           $REGION"
echo "Cloud Run:        $SERVICE"
echo "Previous image:   $PREVIOUS_IMAGE"
echo "New image:        $IMAGE"
echo ""

echo "Current Git changes:"
git status --short

read -r -p "Continue with backend deployment? (yes/no): " CONFIRM
if [[ "$CONFIRM" != "yes" ]]; then
    echo "Deployment cancelled."
    exit 0
fi

# Configure Docker authentication
echo ""
echo "Configuring Artifact Registry authentication..."
gcloud auth configure-docker "$REGISTRY" --quiet

# Build backend image from project root
echo ""
echo "Building backend Docker image..."

docker build \
    --build-arg GIT_SHA="$TAG" \
    -t "$IMAGE" \
    -f Dockerfile \
    .

# Push image
echo ""
echo "Pushing image to Artifact Registry..."
docker push "$IMAGE"

# Deploy ONLY the new image.
# This preserves existing service environment, IAM, resources,
# service account, networking and scaling configuration.
echo ""
echo "Updating Cloud Run backend image..."

gcloud run services update "$SERVICE" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --image="$IMAGE" \
    --platform=managed

SERVICE_URL="$(gcloud run services describe "$SERVICE" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --format='value(status.url)')"

echo ""
echo "Checking backend availability: $SERVICE_URL"

HEALTHY=false

for attempt in $(seq 1 12); do
    if curl --silent --show-error --fail \
        --max-time 20 \
        "$SERVICE_URL/" >/dev/null 2>&1; then
        HEALTHY=true
        break
    fi

    echo "Attempt $attempt/12: backend not responding yet..."
    sleep 5
done

if [[ "$HEALTHY" == "true" ]]; then
    echo ""
    echo "=========================================="
    echo " BACKEND DEPLOYMENT SUCCESSFUL"
    echo "=========================================="
    echo "Service: $SERVICE"
    echo "URL:     $SERVICE_URL"
    echo "Image:   $IMAGE"
    echo ""
    gcloud run services describe "$SERVICE" \
        --project="$PROJECT_ID" \
        --region="$REGION" \
        --format='yaml(status.latestReadyRevisionName,status.url)'
else
    echo ""
    echo "ERROR: Backend root health check failed."
    echo "Attempting rollback to previous image..."

    gcloud run services update "$SERVICE" \
        --project="$PROJECT_ID" \
        --region="$REGION" \
        --image="$PREVIOUS_IMAGE" \
        --platform=managed

    echo "Rollback command completed."
    echo "Previous image: $PREVIOUS_IMAGE"
    exit 1
fi
