import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { DEFAULT_SETTINGS } from "./settings";

let bootstrapped = false;

/**
 * 首次启动初始化：默认管理员、默认系统设置、通知规则。
 * 幂等，可在请求入口安全调用。
 */
export async function ensureBootstrap() {
  if (bootstrapped) return;
  try {
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      const username = process.env.ADMIN_USERNAME || "admin";
      const password = process.env.ADMIN_PASSWORD || "admin123";
      const passwordHash = await bcrypt.hash(password, 10);
      await prisma.user.upsert({
        where: { username },
        update: {},
        create: {
          username,
          passwordHash,
          displayName: "系统管理员",
          role: "admin",
          status: "active",
        },
      });
      if (!process.env.ADMIN_PASSWORD) {
        console.warn(
          `[QuizForge] 已创建默认管理员 ${username} / admin123，请登录后立即修改密码（或通过 ADMIN_PASSWORD 环境变量指定）。`
        );
      }
    }

    const existingSettings = await prisma.systemSetting.findMany({ select: { key: true } });
    const existingKeys = new Set(existingSettings.map((item) => item.key));
    const missing = Object.entries(DEFAULT_SETTINGS).filter(([key]) => !existingKeys.has(key));
    if (missing.length > 0) {
      await prisma.systemSetting.createMany({
        data: missing.map(([key, value]) => ({ key, value })),
      });
    }

    const events = ["exam_created", "exam_submitted", "exam_finished"];
    for (const event of events) {
      await prisma.notificationRule.upsert({
        where: { event },
        update: {},
        create: { event, enabled: false, channelIds: "[]" },
      });
    }
    bootstrapped = true;
  } catch (error) {
    console.error("[QuizForge] bootstrap failed", error);
  }
}
