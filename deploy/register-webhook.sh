#!/usr/bin/env bash
# Registers the Strava push subscription (one per Strava API app). Run on the server after deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
curl -sS -X POST https://www.strava.com/api/v3/push_subscriptions \
  -F client_id="$STRAVA_CLIENT_ID" -F client_secret="$STRAVA_CLIENT_SECRET" \
  -F callback_url="$APP_URL/api/strava/webhook" -F verify_token="$STRAVA_WEBHOOK_VERIFY_TOKEN"
echo
