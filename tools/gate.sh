#!/usr/bin/env bash
# 머지 전 검사. DB 테스트(npm run db:test)는 Docker가 필요해서 여기서 돌리지 않는다.
set -euo pipefail
cd "$(dirname "$0")/../backend"
npm ci --silent
npm run check
