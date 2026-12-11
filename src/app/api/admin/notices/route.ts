import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { sendChannelMessage } from "@/lib/notify";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const notices = await prisma.systemNotice.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return ok({ items: notices });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{
    title?: string;
    content?: string;
    level?: string;
    expiresAt?: string;
    notifyAll?: boolean;
    channelIds?: string[];
  }>(request);

  const title = (body.title || "").trim();
  if (!title) return fail("通知标题不能为空");
  const content = (body.content || "").trim();
  const level = ["info", "warning", "success", "urgent"].includes(body.level || "") ? body.level! : "info";
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) return fail("失效时间格式不正确");

  const notice = await prisma.systemNotice.create({
    data: { title, content, level, expiresAt, createdById: auth.user.id },
  });

  let userNotified = 0;
  if (body.notifyAll) {
    const users = await prisma.user.findMany({ where: { status: "active" }, select: { id: true } });
    if (users.length > 0) {
      await prisma.notification.createMany({
        data: users.map((user) => ({
          userId: user.id,
          title,
          content,
          type: "system",
          level: level === "urgent" ? "urgent" : "normal",
        })),
      });
      userNotified = users.length;
    }
  }

  const channelIds = (body.channelIds || []).filter((id) => typeof id === "string");
  let channelResults: Array<{ name: string; success: boolean; message?: string }> = [];
  if (channelIds.length > 0) {
    const channels = await prisma.notificationChannel.findMany({
      where: { id: { in: channelIds }, enabled: true },
    });
    for (const channel of channels) {
      const result = await sendChannelMessage(channel, title, content);
      channelResults.push({ name: channel.name, success: result.success, message: result.message });
      await prisma.notificationLog.create({
        data: {
          event: "notice",
          channelId: channel.id,
          channelName: channel.name,
          title,
          content,
          status: result.success ? "success" : "failed",
          error: result.success ? null : result.message || null,
        },
      });
    }
  }

  return ok({ id: notice.id, userNotified, channelResults });
}
