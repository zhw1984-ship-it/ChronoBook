#!/bin/bash
cd "$(dirname "$0")" || exit 1
chmod +x ./ChronoBookSync-mac 2>/dev/null
./ChronoBookSync-mac "$@"
