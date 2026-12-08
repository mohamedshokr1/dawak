#!/usr/bin/env bash
# Deploys dist/ to the dawak Worker on Cloudflare.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"
NAME="${1:-dawak}"
node scripts/build.mjs
printf '{"main_module":"worker.js","compatibility_date":"2026-01-01"}' > dist/metadata.json
curl -sS --max-time 90 -X PUT \
  "https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/workers/scripts/${NAME}" \
  -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
  -F "metadata=@dist/metadata.json;type=application/json" \
  -F "worker.js=@dist/worker.js;type=application/javascript+module" \
  -F "util.js=@dist/util.js;type=application/javascript+module" \
  -F "egyptdwa.js=@dist/egyptdwa.js;type=application/javascript+module" \
  -F "info.js=@dist/info.js;type=application/javascript+module" \
  -F "swap.js=@dist/swap.js;type=application/javascript+module" \
  -F "assets.js=@dist/assets.js;type=application/javascript+module" \
  -F "fonts.js=@dist/fonts.js;type=application/javascript+module" \
  -o dist/deploy.json -w 'deploy=%{http_code}\n'
head -c 400 dist/deploy.json; echo
