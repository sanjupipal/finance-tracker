#!/bin/bash
# Loads Backend/deployment/gcp/.env.local (git-ignored) into the environment.
# Source this file; do not execute it. Variables already set in the environment win over the file.
# The file is parsed line by line as KEY=VALUE, never executed.

_GCP_ENV_FILE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.env.local"

if [ -f "$_GCP_ENV_FILE" ]; then
    while IFS= read -r _line || [ -n "$_line" ]; do
        case "$_line" in
            ''|'#'*) continue ;;
        esac
        _key="${_line%%=*}"
        _value="${_line#*=}"
        [[ "$_key" =~ ^[A-Z_][A-Z0-9_]*$ ]] || continue
        if [ -z "${!_key+x}" ]; then
            export "$_key=$_value"
        fi
    done < "$_GCP_ENV_FILE"
else
    echo "⚠️ $_GCP_ENV_FILE not found; using script defaults" >&2
fi

unset _GCP_ENV_FILE _line _key _value
