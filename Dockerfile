# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# 依赖安装、Prisma 生成与 next build 全部在原生构建平台执行（交叉编译），
# 不在 arm64 QEMU 下跑构建，避免缓慢与 next build 触发 SIGILL。
# 注意：FROM --platform 必须直接引用镜像；引用阶段名时平台标记不会生效。
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="file:/app/data/quizforge.db"
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 独立的 Prisma CLI 运行环境，避免把完整开发依赖装入运行镜像。
# 同样在构建平台安装，并显式下载 amd64 / arm64 两套 musl 引擎，运行镜像按架构自动选择。
FROM --platform=$BUILDPLATFORM node:22-alpine AS prisma-cli
ENV PRISMA_CLI_BINARY_TARGETS="linux-musl-openssl-3.0.x,linux-musl-arm64-openssl-3.0.x"
RUN apk add --no-cache libc6-compat openssl
WORKDIR /prisma
COPY package-lock.json ./
RUN echo '{"name":"prisma-cli-runtime","private":true}' > package.json \
    && node -e "const lock=require('./package-lock.json');const version=lock.packages['node_modules/prisma'].version;require('fs').writeFileSync('prisma-version.txt',version)" \
    && npm install --no-save --no-package-lock --no-audit --no-fund "prisma@$(cat prisma-version.txt)"

FROM base AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Shanghai \
    DATABASE_URL="file:/app/data/quizforge.db"

RUN apk add --no-cache su-exec tzdata \
    && addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Prisma CLI 与其完整依赖用于容器启动时执行 db push
COPY --from=prisma-cli --chown=nextjs:nodejs /prisma/node_modules /prisma-cli/node_modules
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --chown=nextjs:nodejs docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh \
    && mkdir -p /app/data \
    && chown -R nextjs:nodejs /app/data

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/login >/dev/null || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
