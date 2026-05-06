#!/usr/bin/env bash
# Build the generator zip and update the Lambda function.
#
# Required env:
#   CURIOSA_LAMBDA_NAME       Lambda function name
#
# Usage:
#   CURIOSA_LAMBDA_NAME=curiosa-generator ./infra/deploy-lambda.sh

set -euo pipefail

: "${CURIOSA_LAMBDA_NAME:?CURIOSA_LAMBDA_NAME is required}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GEN="$ROOT/generator"

cd "$GEN"

echo "Installing dependencies..."
rm -rf node_modules
npm install --omit=dev --silent

echo "Building zip..."
rm -f curiosa-generator.zip
zip -qr curiosa-generator.zip \
  handler.js config.js claude.js storage.js dedupe.js images.js prompts.js concurrency.js local.js \
  sources/ \
  node_modules/ \
  package.json

echo "Updating Lambda code..."
aws lambda update-function-code \
  --function-name "$CURIOSA_LAMBDA_NAME" \
  --zip-file "fileb://curiosa-generator.zip" \
  > /dev/null

echo "Done. Zip at $GEN/curiosa-generator.zip"
