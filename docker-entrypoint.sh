#!/bin/sh
set -e

# 首次以 root 启动时，按 PUID/PGID 准备运行用户并修正数据目录权限，然后降权运行
if [ "$(id -u)" = "0" ]; then
  PUID=${PUID:-1001}
  PGID=${PGID:-1001}

  if ! awk -F: -v gid="$PGID" '$3==gid {found=1} END {exit !found}' /etc/group; then
    addgroup -g "$PGID" -S quizforge
  fi
  GROUP_NAME=$(awk -F: -v gid="$PGID" '$3==gid {print $1; exit}' /etc/group)
  if ! awk -F: -v uid="$PUID" '$3==uid {found=1} END {exit !found}' /etc/passwd; then
    adduser -u "$PUID" -S -G "${GROUP_NAME:-quizforge}" quizforge
  fi

  mkdir -p /app/data /app/.next/cache
  chown -R "$PUID:$PGID" /app/data /app/.next/cache

  exec su-exec "$PUID:$PGID" "$0" "$@"
fi

if [ "${RUN_DB_PUSH:-true}" = "true" ]; then
  echo "[QuizForge] applying database schema..."
  node /prisma-cli/node_modules/prisma/build/index.js db push --schema=/app/prisma/schema.prisma --skip-generate
fi

exec node server.js
