#!/usr/bin/env bash
set -euo pipefail
source ./scripts/project-id.sh
if [[ "$1" == "prebuild" ]]; then
    exec expo "$@"
fi
exec bash ../../../packages/mobile-app/scripts/eas-local-build.sh -p android "$@"
