import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// SQLite 使用 WAL 提升读写并发，并设置忙等待避免瞬时锁冲突
const globalForPragma = globalThis as unknown as { qfPragmaReady?: boolean };
if (!globalForPragma.qfPragmaReady) {
  globalForPragma.qfPragmaReady = true;
  prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL").catch(() => undefined);
  prisma.$queryRawUnsafe("PRAGMA busy_timeout=5000").catch(() => undefined);
}
