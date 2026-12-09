import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  qfPragmaReady?: boolean;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

// 生产环境同样复用全局实例：Next.js 会为不同路由打包出多份模块，
// 若各路由各自创建 PrismaClient，恢复备份替换数据库文件后会残留旧连接导致 P1008 超时。
globalForPrisma.prisma = prisma;

/** 重新应用 SQLite 连接参数；恢复备份后需要调用。 */
export async function applySqlitePragmas() {
  await prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL");
  await prisma.$queryRawUnsafe("PRAGMA busy_timeout=5000");
}

// SQLite 使用 WAL 提升读写并发，并设置忙等待避免瞬时锁冲突
if (!globalForPrisma.qfPragmaReady) {
  globalForPrisma.qfPragmaReady = true;
  applySqlitePragmas().catch(() => undefined);
}
