#!/usr/bin/env bash

set -Eeuo pipefail

# ============================================================
# OpenCode + Ollama Local Setup
# ============================================================
#
# What this script does:
#   1. Checks required commands
#   2. Displays versions before making changes
#   3. Checks Ollama server/API
#   4. Detects installed Ollama models
#   5. Backs up existing opencode.json
#   6. Creates/updates project opencode.json
#   7. Verifies the resulting configuration
#
# What this script does NOT do:
#   - Install software
#   - Upgrade software
#   - Delete existing configuration
#   - Pull/download an Ollama model automatically
#
# Usage:
#   chmod +x setup-opencode-ollama.sh
#   ./setup-opencode-ollama.sh
#
# ============================================================

SCRIPT_NAME="$(basename "$0")"
PROJECT_DIR="$(pwd)"
OPENCODE_CONFIG="${PROJECT_DIR}/opencode.json"
BACKUP_DIR="${PROJECT_DIR}/.opencode-backups"

OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-http://localhost:11434}"
OLLAMA_OPENAI_URL="${OLLAMA_OPENAI_URL:-${OLLAMA_BASE_URL}/v1}"

# ------------------------------------------------------------
# Colors
# ------------------------------------------------------------

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# ------------------------------------------------------------
# Helpers
# ------------------------------------------------------------

log() {
    echo -e "${BLUE}[INFO]${NC} $*"
}

success() {
    echo -e "${GREEN}[OK]${NC} $*"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $*"
}

error() {
    echo -e "${RED}[ERROR]${NC} $*"
}

section() {
    echo
    echo "============================================================"
    echo " $*"
    echo "============================================================"
}

command_exists() {
    command -v "$1" >/dev/null 2>&1
}

version_or_missing() {
    local command_name="$1"
    local version_command="$2"

    if command_exists "$command_name"; then
        echo "$($version_command 2>&1 | head -n 1)"
    else
        echo "NOT INSTALLED"
    fi
}

# ------------------------------------------------------------
# Initial information
# ------------------------------------------------------------

section "Environment"

echo "Script       : ${SCRIPT_NAME}"
echo "Project      : ${PROJECT_DIR}"
echo "OpenCode cfg : ${OPENCODE_CONFIG}"
echo "Ollama       : ${OLLAMA_BASE_URL}"
echo "Ollama API   : ${OLLAMA_OPENAI_URL}"

# ------------------------------------------------------------
# Version checks
# ------------------------------------------------------------

section "Version Checks"

echo
echo "Java:"
version_or_missing java "java -version"

echo
echo "Node.js:"
version_or_missing node "node --version"

echo
echo "npm:"
version_or_missing npm "npm --version"

echo
echo "OpenCode:"
version_or_missing opencode "opencode --version"

echo
echo "Ollama:"
version_or_missing ollama "ollama --version"

# ------------------------------------------------------------
# Required commands
# ------------------------------------------------------------

section "Required Software Validation"

MISSING=0

if command_exists opencode; then
    success "OpenCode is installed"
else
    error "OpenCode is NOT installed"
    MISSING=1
fi

if command_exists ollama; then
    success "Ollama is installed"
else
    error "Ollama is NOT installed"
    MISSING=1
fi

if [[ "$MISSING" -ne 0 ]]; then
    echo
    error "Required software is missing."
    echo
    echo "No configuration changes were made."
    echo
    echo "Install the missing software and run this script again."
    exit 1
fi

# ------------------------------------------------------------
# Capture versions
# ------------------------------------------------------------

OPENCODE_VERSION="$(opencode --version 2>&1 | head -n 1 || true)"
OLLAMA_VERSION="$(ollama --version 2>&1 | head -n 1 || true)"

log "Detected OpenCode: ${OPENCODE_VERSION}"
log "Detected Ollama : ${OLLAMA_VERSION}"

# ------------------------------------------------------------
# Ollama process/API validation
# ------------------------------------------------------------

section "Ollama Server Validation"

if curl -fsS --max-time 5 "${OLLAMA_BASE_URL}/api/tags" >/tmp/opencode-ollama-tags.json 2>/dev/null; then
    success "Ollama API is reachable at ${OLLAMA_BASE_URL}"
else
    warn "Ollama API is not reachable at ${OLLAMA_BASE_URL}"

    echo
    echo "Trying to determine whether Ollama is running..."

    if pgrep -x ollama >/dev/null 2>&1; then
        warn "Ollama process appears to be running, but the API is not reachable."
    else
        warn "Ollama process is not running."
    fi

    echo
    echo "Start Ollama and run this script again."
    echo
    echo "For example:"
    echo
    echo "    ollama serve"
    echo

    exit 1
fi

# ------------------------------------------------------------
# Detect installed models
# ------------------------------------------------------------

section "Ollama Models"

MODEL_LIST="$(ollama list 2>/dev/null || true)"

if [[ -z "${MODEL_LIST}" ]]; then
    warn "No Ollama models were detected."
    echo
    echo "You need at least one completion/coding model."
    echo
    echo "Example:"
    echo
    echo "    ollama pull qwen3-coder"
    echo
    echo "Then run this script again."
    exit 1
fi

echo "${MODEL_LIST}"
echo

# ------------------------------------------------------------
# Select model
# ------------------------------------------------------------

DEFAULT_MODEL=""

# Prefer qwen3-coder if installed.
if echo "${MODEL_LIST}" | grep -qE '^qwen3-coder([:[:space:]]|$)'; then
    DEFAULT_MODEL="qwen3-coder"
fi

# Otherwise use the first model returned by ollama list.
if [[ -z "${DEFAULT_MODEL}" ]]; then
    DEFAULT_MODEL="$(
        echo "${MODEL_LIST}" |
        tail -n +2 |
        awk 'NF {print $1; exit}'
    )"
fi

if [[ -z "${DEFAULT_MODEL}" ]]; then
    error "Unable to determine an Ollama model."
    exit 1
fi

log "Selected Ollama model: ${DEFAULT_MODEL}"

# ------------------------------------------------------------
# Verify selected model
# ------------------------------------------------------------

section "Selected Model Validation"

if ollama show "${DEFAULT_MODEL}" >/tmp/opencode-selected-model.txt 2>/dev/null; then
    success "Model '${DEFAULT_MODEL}' is available"
else
    error "Unable to inspect model '${DEFAULT_MODEL}'"
    exit 1
fi

# ------------------------------------------------------------
# Existing OpenCode configuration
# ------------------------------------------------------------

section "Existing OpenCode Configuration"

if [[ -f "${OPENCODE_CONFIG}" ]]; then
    warn "Existing opencode.json detected:"
    echo
    echo "    ${OPENCODE_CONFIG}"
    echo

    mkdir -p "${BACKUP_DIR}"

    TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"
    BACKUP_FILE="${BACKUP_DIR}/opencode.json.${TIMESTAMP}.bak"

    cp "${OPENCODE_CONFIG}" "${BACKUP_FILE}"

    success "Backup created:"
    echo "    ${BACKUP_FILE}"
else
    log "No existing opencode.json found."
fi

# ------------------------------------------------------------
# Validate jq
# ------------------------------------------------------------

section "Configuration Tool Validation"

if command_exists jq; then
    success "jq is installed"
else
    warn "jq is not installed."
    warn "The script will use Python for JSON validation if available."
fi

# ------------------------------------------------------------
# Ask before modification
# ------------------------------------------------------------

section "Configuration Change"

echo
echo "The script is ready to configure:"
echo
echo "    OpenCode"
echo "       -> Ollama"
echo "       -> ${DEFAULT_MODEL}"
echo
echo "Ollama endpoint:"
echo "    ${OLLAMA_OPENAI_URL}"
echo

read -r -p "Apply this OpenCode configuration? [y/N]: " CONFIRM

if [[ ! "${CONFIRM}" =~ ^[Yy]$ ]]; then
    warn "Configuration change cancelled."
    exit 0
fi

# ------------------------------------------------------------
# Create configuration
# ------------------------------------------------------------

section "Writing OpenCode Configuration"

TMP_CONFIG="${OPENCODE_CONFIG}.tmp"

cat > "${TMP_CONFIG}" <<EOF
{
  "\$schema": "https://opencode.ai/config.json",
  "model": "ollama/${DEFAULT_MODEL}",
  "providers": {
    "ollama": {
      "settings": {
        "baseURL": "${OLLAMA_OPENAI_URL}"
      }
    }
  }
}
EOF

mv "${TMP_CONFIG}" "${OPENCODE_CONFIG}"

success "OpenCode configuration written."

# ------------------------------------------------------------
# Validate JSON
# ------------------------------------------------------------

section "Configuration Validation"

if command_exists jq; then

    if jq empty "${OPENCODE_CONFIG}" >/dev/null 2>&1; then
        success "opencode.json contains valid JSON"
    else
        error "Invalid JSON generated."
        exit 1
    fi

elif command_exists python3; then

    if python3 - "${OPENCODE_CONFIG}" <<'PY'
import json
import sys

with open(sys.argv[1], "r", encoding="utf-8") as f:
    json.load(f)

print("Valid JSON")
PY
    then
        success "opencode.json contains valid JSON"
    else
        error "Invalid JSON generated."
        exit 1
    fi

else
    warn "Neither jq nor python3 is available."
    warn "Skipping JSON syntax validation."
fi

# ------------------------------------------------------------
# Display final configuration
# ------------------------------------------------------------

section "Final Configuration"

cat "${OPENCODE_CONFIG}"

# ------------------------------------------------------------
# Final connectivity test
# ------------------------------------------------------------

section "Final Ollama Connectivity Test"

if curl -fsS --max-time 5 "${OLLAMA_BASE_URL}/api/tags" >/dev/null 2>&1; then
    success "Ollama API is reachable"
else
    error "Ollama API connectivity test failed"
    exit 1
fi

# ------------------------------------------------------------
# Completion
# ------------------------------------------------------------

section "Setup Complete"

echo
success "OpenCode is configured to use Ollama."
echo
echo "Provider:"
echo "    ollama"
echo
echo "Model:"
echo "    ollama/${DEFAULT_MODEL}"
echo
echo "Endpoint:"
echo "    ${OLLAMA_OPENAI_URL}"
echo
echo "Configuration:"
echo "    ${OPENCODE_CONFIG}"
echo
echo "Backup directory:"
echo "    ${BACKUP_DIR}"
echo
echo "Next step:"
echo
echo "    opencode"
echo
echo "Then inside OpenCode:"
echo
echo "    /models"
echo
echo "Verify that:"
echo
echo "    ollama/${DEFAULT_MODEL}"
echo
echo "is available."
echo