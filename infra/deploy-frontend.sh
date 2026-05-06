#!/usr/bin/env bash
# Sync the static frontend to S3 and invalidate CloudFront.
#
# Required env:
#   CURIOSA_BUCKET            target S3 bucket
#   CURIOSA_DISTRIBUTION_ID   CloudFront distribution id
#
# Usage:
#   CURIOSA_BUCKET=my-bucket CURIOSA_DISTRIBUTION_ID=E123ABC ./infra/deploy-frontend.sh

set -euo pipefail

: "${CURIOSA_BUCKET:?CURIOSA_BUCKET is required}"
: "${CURIOSA_DISTRIBUTION_ID:?CURIOSA_DISTRIBUTION_ID is required}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FRONTEND="$ROOT/frontend"

echo "Syncing static assets (long cache)..."
aws s3 sync "$FRONTEND/css" "s3://$CURIOSA_BUCKET/css" \
  --cache-control "public, max-age=31536000, immutable" \
  --delete
aws s3 sync "$FRONTEND/js" "s3://$CURIOSA_BUCKET/js" \
  --cache-control "public, max-age=31536000, immutable" \
  --delete

echo "Uploading index.html (no cache)..."
aws s3 cp "$FRONTEND/index.html" "s3://$CURIOSA_BUCKET/index.html" \
  --cache-control "public, max-age=0, must-revalidate" \
  --content-type "text/html; charset=utf-8"

echo "Invalidating CloudFront..."
aws cloudfront create-invalidation \
  --distribution-id "$CURIOSA_DISTRIBUTION_ID" \
  --paths "/index.html" "/css/*" "/js/*"

echo "Done."
