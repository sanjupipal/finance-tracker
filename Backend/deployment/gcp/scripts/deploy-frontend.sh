#!/bin/bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"

echo "=== Deploying Frontend to Firebase Hosting ==="

# Build frontend
cd frontend
npm ci
npm run build

# Deploy to Firebase Hosting
firebase deploy --only hosting

echo "✅ Frontend deployed to Firebase Hosting"
