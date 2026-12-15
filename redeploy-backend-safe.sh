#!/usr/bin/env bash
set -Eeuo pipefail

# ============================================================
# Finance Tracker AI - Safe PostgreSQL-Only Backend Deployment
# ============================================================

PROJECT_ID="trackapp-267319"
REGION="asia-south1"
SERVICE="finance-backend"
AR_REPOSITORY="finance-app"
IMAGE_NAME="backend"
REGISTRY="asia-south1-docker.pkg.dev"
CLOUDSQL_INSTANCE="trackapp-267319:asia-south1:finance-pg"
DATABASE_NAME="finance_tracker"

# Must match the path of the executable JAR in the final Docker image.
APP_JAR_PATH="${APP_JAR_PATH:-/app/app.jar}"

# Adjust to the health endpoint actually exposed by the application.
HEALTH_CHECK_PATH="${HEALTH_CHECK_PATH:-/}"
READY_ATTEMPTS="${READY_ATTEMPTS:-24}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-12}"

# PostgreSQL integration tests run by default. Set false only when
# intentionally skipping tests and accepting that risk.
RUN_GRADLE_TESTS="${RUN_GRADLE_TESTS:-true}"

# Avoid gcloud pager/prompt/TTY issues (including bad file descriptor crashes).
export CLOUDSDK_CORE_DISABLE_PROMPTS=1
export CLOUDSDK_PAGER=""
export PAGER=cat

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || {
  echo "ERROR: Run this script from inside the Git repository."
  exit 1
}
cd "$ROOT"

TMP_DIR="$(mktemp -d)"
CONTAINER_ID=""

cleanup() {
  if [[ -n "$CONTAINER_ID" ]]; then
    docker rm "$CONTAINER_ID" >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

# All gcloud calls use stdin=/dev/null and file-backed stdout/stderr.
# This avoids pager and terminal file-descriptor issues and preserves diagnostics.
gcloud_capture() {
  local output_file="$1"
  shift
  if ! gcloud "$@" --quiet </dev/null >"$output_file" 2>"$TMP_DIR/gcloud-error.log"; then
    echo "ERROR: gcloud command failed: gcloud $*" >&2
    if [[ -s "$TMP_DIR/gcloud-error.log" ]]; then
      cat "$TMP_DIR/gcloud-error.log" >&2
    fi
    return 1
  fi
}

gcloud_check() {
  local description="$1"
  shift
  if ! gcloud "$@" --quiet </dev/null >/dev/null 2>"$TMP_DIR/gcloud-error.log"; then
    echo "ERROR: $description" >&2
    if [[ -s "$TMP_DIR/gcloud-error.log" ]]; then
      cat "$TMP_DIR/gcloud-error.log" >&2
    fi
    return 1
  fi
}

gcloud_value() {
  local output_file="$TMP_DIR/gcloud-value.txt"
  gcloud_capture "$output_file" "$@"
  tr -d '\r\n' < "$output_file"
}

echo "=================================================="
echo " Finance Tracker AI - PostgreSQL Safe Deployment"
echo "=================================================="

# ------------------------------------------------------------
# 1. Verify required tools and repository state
# ------------------------------------------------------------
echo "[1/10] Checking tools and source tree..."

for cmd in gcloud docker git curl jq jar unzip grep find; do
  command -v "$cmd" >/dev/null 2>&1 || {
    echo "ERROR: Required command '$cmd' is not installed."
    exit 1
  }
done

[[ -f Dockerfile ]] || {
  echo "ERROR: Dockerfile not found at repository root."
  exit 1
}
[[ -f build.gradle.kts ]] || {
  echo "ERROR: build.gradle.kts not found at repository root."
  exit 1
}

GIT_SHA="$(git rev-parse --short=12 HEAD)"
BUILD_TIME="$(date -u +%Y%m%d%H%M%S)"
GIT_STATUS="$(git status --porcelain)"

if [[ -n "$GIT_STATUS" ]]; then
  echo ""
  echo "WARNING: The Git working tree contains local changes:"
  git status --short
  read -r -p "Build and deploy these local changes? (yes/no): " DIRTY_CONFIRM
  if [[ "$DIRTY_CONFIRM" != "yes" ]]; then
    echo "Deployment cancelled."
    exit 0
  fi
  WORKTREE_HASH="$(git diff --binary HEAD | sha256sum | cut -c1-10)"
  UNTRACKED_HASH="$(git ls-files --others --exclude-standard -z | xargs -0 -r sha256sum | sha256sum | cut -c1-10)"
  TAG="${GIT_SHA}-dirty${WORKTREE_HASH}${UNTRACKED_HASH}-${BUILD_TIME}"
else
  TAG="${GIT_SHA}-${BUILD_TIME}"
fi

IMAGE="${REGISTRY}/${PROJECT_ID}/${AR_REPOSITORY}/${IMAGE_NAME}:${TAG}"

# ------------------------------------------------------------
# 2. Verify GCP authentication, project, service and registry
# ------------------------------------------------------------
echo "[2/10] Checking Google Cloud access and existing service..."

gcloud_check "GCP authentication failed. Run gcloud auth login." auth print-access-token
ACTIVE_PROJECT="$(gcloud_value config get-value project)"
if [[ "$ACTIVE_PROJECT" != "$PROJECT_ID" ]]; then
  echo "ERROR: Active project is '$ACTIVE_PROJECT'; expected '$PROJECT_ID'."
  exit 1
fi

docker info >/dev/null

SERVICE_JSON="$TMP_DIR/service-before.json"
gcloud_capture "$SERVICE_JSON" run services describe "$SERVICE" \
  --project="$PROJECT_ID" --region="$REGION" --format=json

gcloud_check "Artifact Registry repository was not found or is inaccessible." \
  artifacts repositories describe "$AR_REPOSITORY" \
  --project="$PROJECT_ID" --location="$REGION"

PREVIOUS_IMAGE="$(jq -r '.spec.template.spec.containers[0].image // empty' "$SERVICE_JSON")"
SERVICE_URL="$(jq -r '.status.url // empty' "$SERVICE_JSON")"
if [[ -z "$PREVIOUS_IMAGE" || -z "$SERVICE_URL" ]]; then
  echo "ERROR: Could not determine the existing image or Cloud Run URL."
  exit 1
fi

# ------------------------------------------------------------
# 3. Validate the live Cloud Run PostgreSQL configuration
# ------------------------------------------------------------
echo "[3/10] Validating Cloud Run PostgreSQL configuration..."

ENVIRONMENT="$(jq -c '.spec.template.spec.containers[0].env // []' "$SERVICE_JSON")"

env_exists() {
  jq -e --arg name "$1" 'any(.[]; .name == $name)' <<< "$ENVIRONMENT" >/dev/null
}

env_value() {
  jq -r --arg name "$1" '.[] | select(.name == $name) | (.value // "")' \
    <<< "$ENVIRONMENT" | head -n1
}
PROFILE="$(env_value SPRING_PROFILES_ACTIVE)"
PROFILE_NORMALIZED=",$(printf '%s' "$PROFILE" | tr -d '[:space:]'),"
if [[ "$PROFILE_NORMALIZED" != *",prod,"* ]]; then
  echo "ERROR: SPRING_PROFILES_ACTIVE must include 'prod'. Current value: '${PROFILE:-missing}'."
  exit 1
fi

DB_URL="$(env_value SPRING_DATASOURCE_URL)"
if [[ -z "$DB_URL" || "$DB_URL" != jdbc:postgresql:* || "$DB_URL" == *'${'* ]]; then
  echo "ERROR: SPRING_DATASOURCE_URL is missing, unresolved, or not a PostgreSQL JDBC URL."
  exit 1
fi
DB_URL_LOWER="$(printf '%s' "$DB_URL" | tr '[:upper:]' '[:lower:]')"
if [[ "$DB_URL_LOWER" == *localhost* || "$DB_URL_LOWER" == *127.0.0.1* ]]; then
  echo "ERROR: Production JDBC URL points to localhost."
  exit 1
fi
if [[ "$DB_URL" != *"$DATABASE_NAME"* ]]; then
  echo "ERROR: Production JDBC URL does not reference database '$DATABASE_NAME'."
  exit 1
fi

for variable in SPRING_DATASOURCE_USERNAME SPRING_DATASOURCE_PASSWORD; do
  if ! env_exists "$variable"; then
    echo "ERROR: Required Cloud Run environment variable or secret '$variable' is missing."
    exit 1
  fi
done

DB_DRIVER="$(env_value SPRING_DATASOURCE_DRIVER_CLASS_NAME)"
if [[ -n "$DB_DRIVER" && "$DB_DRIVER" != "org.postgresql.Driver" ]]; then
  echo "ERROR: Unexpected production JDBC driver: '$DB_DRIVER'."
  exit 1
fi

echo "SUCCESS: prod profile, PostgreSQL URL, username and password configuration verified."

# ------------------------------------------------------------
# 4. Validate Cloud SQL attachment / connector mode
# ------------------------------------------------------------
echo "[4/10] Checking Cloud SQL configuration..."

if [[ "$DB_URL" == *"socketFactory=com.google.cloud.sql.postgres.SocketFactory"* ]]; then
  if [[ "$DB_URL" != *"cloudSqlInstance=${CLOUDSQL_INSTANCE}"* ]]; then
    echo "ERROR: JDBC URL references an unexpected Cloud SQL instance."
    exit 1
  fi

  CLOUDSQL_ANNOTATION="$(jq -r '.spec.template.metadata.annotations["run.googleapis.com/cloudsql-instances"] // ""' "$SERVICE_JSON")"
  if [[ ",$CLOUDSQL_ANNOTATION," != *",$CLOUDSQL_INSTANCE,"* ]]; then
    echo "ERROR: Cloud Run is not attached to '$CLOUDSQL_INSTANCE'."
    exit 1
  fi
  SOCKET_FACTORY_REQUIRED=true
  echo "SUCCESS: Cloud SQL instance attachment verified."
else
  SOCKET_FACTORY_REQUIRED=false
  echo "INFO: JDBC URL is not using the PostgreSQL Socket Factory."
fi

# ------------------------------------------------------------
# 5. Validate PostgreSQL-only source/configuration
# ------------------------------------------------------------
echo "[5/10] Checking source and configuration for SQLite remnants..."

PROD_CONFIG="src/main/resources/application-prod.yml"
if [[ ! -f "$PROD_CONFIG" ]]; then
  echo "ERROR: Missing $PROD_CONFIG."
  exit 1
fi
if ! grep -Eq 'driver-class-name:[[:space:]]*org\.postgresql\.Driver' "$PROD_CONFIG"; then
  echo "ERROR: $PROD_CONFIG must explicitly configure org.postgresql.Driver."
  exit 1
fi
if [[ ! -d src/main/resources/db/migration ]] || \
   ! find src/main/resources/db/migration -maxdepth 1 -type f -name '*.sql' -print -quit | grep -q .; then
  echo "ERROR: PostgreSQL Flyway migration directory is missing or empty."
  exit 1
fi

SCAN_PATHS=()
for path in src/main build.gradle.kts Dockerfile docker-compose.yml; do
  [[ -e "$path" ]] && SCAN_PATHS+=("$path")
done

if ((${#SCAN_PATHS[@]})); then
  if grep -RIniE \
    --exclude-dir=.git --exclude-dir=build \
    'org\.xerial|org\.sqlite|jdbc:sqlite|sqlite-jdbc|SQLiteDialect|hibernate-community-dialects|PRAGMA|sqlite_master|FTS5|journal_mode|busy_timeout' \
    "${SCAN_PATHS[@]}"; then
    echo "ERROR: SQLite-specific code/configuration remains. Deployment blocked."
    exit 1
  fi
fi

echo "SUCCESS: No SQLite-specific runtime references detected."

# ------------------------------------------------------------
# 6. Run tests before image build
# ------------------------------------------------------------
echo "[6/10] Running Gradle validation..."

if [[ "$RUN_GRADLE_TESTS" == "true" ]]; then
  [[ -x ./gradlew ]] || {
    echo "ERROR: Gradle wrapper is missing or not executable."
    exit 1
  }
  ./gradlew clean test
else
  echo "WARNING: Gradle tests explicitly skipped (RUN_GRADLE_TESTS=false)."
fi

# ------------------------------------------------------------
# 7. Confirm and build image
# ------------------------------------------------------------
echo "[7/10] Preparing Docker image..."
echo "Project:        $PROJECT_ID"
echo "Region:         $REGION"
echo "Service:        $SERVICE"
echo "Previous image: $PREVIOUS_IMAGE"
echo "New image:      $IMAGE"

read -r -p "Continue with backend deployment? (yes/no): " CONFIRM
if [[ "$CONFIRM" != "yes" ]]; then
  echo "Deployment cancelled."
  exit 0
fi

gcloud_check "Artifact Registry Docker authentication failed." \
  auth configure-docker "$REGISTRY"

docker build --pull \
  --build-arg GIT_SHA="$TAG" \
  -t "$IMAGE" \
  -f Dockerfile .

# ------------------------------------------------------------
# 8. Inspect the executable JAR inside the built image
# ------------------------------------------------------------
echo "[8/10] Inspecting packaged runtime dependencies..."

CONTAINER_ID="$(docker create "$IMAGE")"
docker cp "${CONTAINER_ID}:${APP_JAR_PATH}" "$TMP_DIR/app.jar"
jar tf "$TMP_DIR/app.jar" > "$TMP_DIR/image-contents.txt"

require_jar() {
  local pattern="$1"
  local description="$2"
  if ! grep -Eq "$pattern" "$TMP_DIR/image-contents.txt"; then
    echo "ERROR: Missing packaged dependency: $description"
    exit 1
  fi
  echo "VERIFIED: $description"
}

require_jar '^BOOT-INF/lib/postgresql-[^/]+\.jar$' 'PostgreSQL JDBC driver'
require_jar '^BOOT-INF/lib/flyway-core-[^/]+\.jar$' 'Flyway core'
require_jar '^BOOT-INF/lib/flyway-database-postgresql-[^/]+\.jar$' 'Flyway PostgreSQL support'

if grep -Eiq '^BOOT-INF/lib/(sqlite-jdbc|hibernate-community-dialects)-' "$TMP_DIR/image-contents.txt"; then
  echo "ERROR: SQLite runtime dependency found in executable JAR."
  exit 1
fi

if [[ "$SOCKET_FACTORY_REQUIRED" == "true" ]]; then
  SOCKET_LIBRARY="$(grep -E '^BOOT-INF/lib/postgres-socket-factory-[^/]+\.jar$' \
    "$TMP_DIR/image-contents.txt" | head -n1 || true)"
  if [[ -z "$SOCKET_LIBRARY" ]]; then
    echo "ERROR: PostgreSQL Cloud SQL Socket Factory dependency is missing from the JAR."
    exit 1
  fi
  unzip -p "$TMP_DIR/app.jar" "$SOCKET_LIBRARY" > "$TMP_DIR/postgres-socket-factory.jar"
  if ! jar tf "$TMP_DIR/postgres-socket-factory.jar" | \
       grep -Fxq 'com/google/cloud/sql/postgres/SocketFactory.class'; then
    echo "ERROR: Expected Cloud SQL PostgreSQL Socket Factory class was not found."
    exit 1
  fi
  echo "VERIFIED: Cloud SQL PostgreSQL Socket Factory implementation"
fi

docker rm "$CONTAINER_ID" >/dev/null
CONTAINER_ID=""

# ------------------------------------------------------------
# 9. Push and deploy image (only image is changed)
# ------------------------------------------------------------
echo "[9/10] Pushing and deploying image..."

gcloud_check "Artifact Registry push authentication failed." \
  auth configure-docker "$REGISTRY"
docker push "$IMAGE"

# All gcloud operations are non-interactive and redirected to files.
if ! gcloud run services update "$SERVICE" \
  --project="$PROJECT_ID" \
  --region="$REGION" \
  --image="$IMAGE" \
  --platform=managed \
  --quiet </dev/null >"$TMP_DIR/deploy-output.log" 2>"$TMP_DIR/gcloud-error.log"; then
  echo "ERROR: Cloud Run update failed."
  cat "$TMP_DIR/gcloud-error.log" >&2 || true
  cat "$TMP_DIR/deploy-output.log" >&2 || true
  exit 1
fi

# ------------------------------------------------------------
# Readiness and rollback helpers
# ------------------------------------------------------------
wait_for_revision_ready() {
  READY_REVISION=""

  for attempt in $(seq 1 "$READY_ATTEMPTS"); do
    local current_json="$TMP_DIR/current-service.json"
    local revision_json="$TMP_DIR/current-revision.json"
    local created_revision
    local ready_revision
    local condition

    if ! gcloud_capture "$current_json" run services describe "$SERVICE" \
      --project="$PROJECT_ID" --region="$REGION" --format=json; then
      echo "Waiting for Cloud Run service metadata..."
      sleep 5
      continue
    fi

    created_revision="$(jq -r '.status.latestCreatedRevisionName // empty' "$current_json")"
    ready_revision="$(jq -r '.status.latestReadyRevisionName // empty' "$current_json")"

    if [[ -n "$created_revision" ]] && \
       gcloud_capture "$revision_json" run revisions describe "$created_revision" \
         --project="$PROJECT_ID" --region="$REGION" --format=json; then

      condition="$(jq -r '[.status.conditions[]? | select(.type == "Ready")][0].status // ""' "$revision_json")"

      if [[ "$condition" == "True" && "$ready_revision" == "$created_revision" ]]; then
        READY_REVISION="$created_revision"
        return 0
      fi

      if [[ "$condition" == "False" ]]; then
        echo "ERROR: Cloud Run revision '$created_revision' failed readiness." >&2
        jq -r '.status.conditions[]? | select(.type == "Ready") | "Reason: \(.reason // "unknown")\nMessage: \(.message // "unknown")"' \
          "$revision_json" >&2
        return 1
      fi
    fi

    echo "Waiting for Cloud Run readiness: $attempt/$READY_ATTEMPTS"
    sleep 5
  done

  echo "ERROR: Timed out waiting for Cloud Run revision readiness." >&2
  return 1
}

rollback_previous_image() {
  echo ""
  echo "Attempting rollback to previous image..."

  if ! gcloud run services update "$SERVICE" \
    --project="$PROJECT_ID" --region="$REGION" \
    --image="$PREVIOUS_IMAGE" --platform=managed --quiet \
    </dev/null >"$TMP_DIR/rollback-output.log" 2>"$TMP_DIR/gcloud-error.log"; then
    echo "CRITICAL: Rollback command failed."
    cat "$TMP_DIR/gcloud-error.log" >&2 || true
    return 1
  fi

  if wait_for_revision_ready; then
    echo "SUCCESS: Previous image is running in revision '$READY_REVISION'."
    return 0
  fi

  echo "CRITICAL: Rollback revision readiness could not be verified."
  return 1
}

if ! wait_for_revision_ready; then
  rollback_previous_image || true
  exit 1
fi
NEW_REVISION="$READY_REVISION"

# ------------------------------------------------------------
# 10. HTTP health check and deployment result
# ------------------------------------------------------------
echo "[10/10] Checking application HTTP health..."

SERVICE_URL="$(gcloud_value run services describe "$SERVICE" \
  --project="$PROJECT_ID" --region="$REGION" --format='value(status.url)')"
HEALTH_URL="${SERVICE_URL%/}${HEALTH_CHECK_PATH}"
HEALTHY=false

for attempt in $(seq 1 "$HEALTH_ATTEMPTS"); do
  if curl --silent --show-error --fail --location --max-time 20 \
    "$HEALTH_URL" >/dev/null 2>&1; then
    HEALTHY=true
    break
  fi
  echo "Health check attempt $attempt/$HEALTH_ATTEMPTS failed; retrying..."
  sleep 5
done

if [[ "$HEALTHY" != "true" ]]; then
  echo "ERROR: HTTP health check failed: $HEALTH_URL"
  rollback_previous_image || true
  exit 1
fi

echo ""
echo "=================================================="
echo " BACKEND DEPLOYMENT SUCCESSFUL"
echo "=================================================="
echo "Project:       $PROJECT_ID"
echo "Region:        $REGION"
echo "Service:       $SERVICE"
echo "Revision:      $NEW_REVISION"
echo "Image:         $IMAGE"
echo "Database:      PostgreSQL"
echo "Cloud SQL:     $CLOUDSQL_INSTANCE"
echo "Profile:       prod"
echo "Health:        PASS"
echo "Service URL:   $SERVICE_URL"
echo "Previous image (rollback): $PREVIOUS_IMAGE"
echo ""
echo "Deployment completed successfully."
