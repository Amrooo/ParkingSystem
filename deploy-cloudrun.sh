#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${1:-}"
REGION="${2:-me-central1}"
SERVICE_NAME="saaed-smart-parking"

if [ -z "$PROJECT_ID" ]; then
  echo "Usage: ./deploy-cloudrun.sh <GCP_PROJECT_ID> [REGION]"
  echo "Example: ./deploy-cloudrun.sh saaed-smart-parking-prod me-central1"
  exit 1
fi

echo "Deploying ${SERVICE_NAME} to Google Cloud Run (Project: ${PROJECT_ID}, Region: ${REGION})..."

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud run deploy "$SERVICE_NAME" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --port 8080 \
  --memory 2Gi \
  --cpu 2 \
  --min-instances 1 \
  --max-instances 1 \
  --timeout 300 \
  --set-env-vars "NODE_ENV=production,TZ=Asia/Dubai"

echo ""
echo "Deployment complete! Open your Cloud Run HTTPS URL:"
echo "  - Admin / Operations : <URL>/"
echo "  - Towing Manager     : <URL>/towing"
echo "  - Field Inspector    : <URL>/field"
echo "  - Customer App       : <URL>/customer"
