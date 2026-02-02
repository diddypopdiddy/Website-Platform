#!/usr/bin/env bash
set -euo pipefail

API_ORIGIN="${API_ORIGIN:-http://localhost:8080}"

echo "Checking API health at $API_ORIGIN/health ..."
curl -fsS "$API_ORIGIN/health" | cat
echo
echo "OK"

