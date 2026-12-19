#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"

SERVICE=$1
TAG=$2
PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || echo "")}

if [ -z "$PROJECT_ID" ]; then
    echo "❌ No GCP project configured"
    echo "Run: gcloud config set project <PROJECT_ID>"
    exit 1
fi

if [ -z "$TAG" ]; then
    echo "❌ Missing tag argument"
    echo "Usage: $0 <backend|worker> <tag>"
    exit 1
fi

case "$SERVICE" in
    backend)
        DOCKERFILE="Dockerfile"
        BUILD_CONTEXT="."
        IMAGE_REPO="asia-south1-docker.pkg.dev/${PROJECT_ID}/${GCP_ARTIFACT_REPOSITORY:-finance-tracker-docker}/backend"
        ;;
    worker)
        DOCKERFILE="deployment/docker/worker.Dockerfile"
        BUILD_CONTEXT="deployment/docker"
        IMAGE_REPO="asia-south1-docker.pkg.dev/${PROJECT_ID}/${GCP_ARTIFACT_REPOSITORY:-finance-tracker-docker}/worker"
        ;;
    *)
        echo "❌ Unknown service: $SERVICE"
        echo "Valid services: backend, worker"
        exit 1
        ;;
esac

echo "=== Building $SERVICE Docker image ==="

# Build multi-stage Docker image
docker build -t ${IMAGE_REPO}:${TAG} \
    -f $DOCKERFILE \
    --build-arg GIT_SHA=${TAG} \
    $BUILD_CONTEXT

echo "✅ Built ${IMAGE_REPO}:${TAG}"

echo "=== Pushing ${IMAGE_REPO}:${TAG} to Artifact Registry ==="
docker push ${IMAGE_REPO}:${TAG}
echo "✅ ${IMAGE_REPO}:${TAG} pushed to Artifact Registry"

echo ""
echo "=== Build Complete ==="
echo "Image: ${IMAGE_REPO}:${TAG}"
echo "Do NOT use 'latest' for production images. Always use SHA or release tag."