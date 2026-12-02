#!/bin/sh
set -e

mkdir -p /app/data

if [ "${RUN_DB_PUSH:-true}" = "true" ]; then
  echo "[QuizForge] applying database schema..."
  node /prisma-cli/node_modules/prisma/build/index.js db push --schema=/app/prisma/schema.prisma --skip-generate
fi

exec node server.js
