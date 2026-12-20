#!/usr/bin/env bash
set -euo pipefail

# Reuse the local project's ID without importing development API settings.
if [[ -z "${NAVIGATOR_EAS_PROJECT_ID:-}" ]]; then
    unset NAVIGATOR_EAS_PROJECT_ID
    NAVIGATOR_EAS_PROJECT_ID="$(dotenv -e .env.development.local -p NAVIGATOR_EAS_PROJECT_ID || true)"
    export NAVIGATOR_EAS_PROJECT_ID
fi

: "${NAVIGATOR_EAS_PROJECT_ID:?Set NAVIGATOR_EAS_PROJECT_ID in apps/navigator/mobile/.env.local before submitting}"
profile="$APP_ENV"
if [[ "$APP_ENV" == "staging" ]]; then
    profile=testing
fi
exec eas submit -p android --profile "$profile" "$@"
