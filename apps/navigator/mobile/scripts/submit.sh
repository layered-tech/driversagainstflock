#!/usr/bin/env bash
set -euo pipefail
source ./scripts/project-id.sh
profile="$APP_ENV"
if [[ "$APP_ENV" == "staging" ]]; then
    profile=testing
fi
exec eas submit -p android --profile "$profile" "$@"
