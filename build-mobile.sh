#!/usr/bin/env bash
set -euo pipefail

API_URL="${1:-}"
PLATFORM="${2:-all}" # android | ios | all

if [ -z "$API_URL" ]; then
  echo "Usage: ./build-mobile.sh <BACKEND_HTTPS_URL> [android|ios|all]"
  echo "Example: ./build-mobile.sh https://saaed-smart-parking-xxxxx-me.a.run.app all"
  exit 1
fi

# Trim trailing slash
API_URL="${API_URL%/}"

echo "1/3 Building SAAED Smart Parking mobile bundle (API: ${API_URL})..."
VITE_API_BASE_URL="$API_URL" npm run build:mobile

echo "2/3 Ensuring Capacitor native platforms are installed..."
if [ "$PLATFORM" = "android" ] || [ "$PLATFORM" = "all" ]; then
  if [ ! -d "node_modules/@capacitor/android" ]; then
    npm install @capacitor/android --legacy-peer-deps
  fi
  if [ ! -d "android" ]; then
    npx cap add android
  fi
fi

if [ "$PLATFORM" = "ios" ] || [ "$PLATFORM" = "all" ]; then
  if [ ! -d "node_modules/@capacitor/ios" ]; then
    npm install @capacitor/ios --legacy-peer-deps
  fi
  if [ ! -d "ios" ]; then
    npx cap add ios
  fi
fi

echo "3/3 Syncing web assets into native Capacitor project(s)..."
npx cap sync

echo ""
echo "Mobile app build & sync complete!"
echo "  - Android (APK / AAB for Google Play) : npx cap open android"
echo "  - iOS (TestFlight / App Store)        : npx cap open ios"
