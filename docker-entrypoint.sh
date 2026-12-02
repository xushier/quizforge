#!/bin/sh
set -e

# 以 root 启动时先修正挂载目录权限，再降权为 nextjs 运行
if [ "$(id -u)" = "0" ]; then
  mkdir -p /app/data
  chown -R nextjs:nodejs /app/data
  exec su-exec nextjs "$0" "$@"
fi

if [ "${RUN_DB_PUSH:-true}" = "true" ]; then
  echo "[QuizForge] applying database schema..."
  node /prisma-cli/node_modules/prisma/build/index.js db push --schema=/app/prisma/schema.prisma --skip-generate
fi

exec node server.js
