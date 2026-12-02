import { prisma } from "@/lib/db";
import { fail, ok, requireApiAdmin } from "@/lib/api";
import { sendTestNotification } from "@/lib/notify";

export const maxDuration = 60;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const channel = await prisma.notificationChannel.findUnique({ where: { id } });
  if (!channel) return fail("渠道不存在", 404);

  const result = await sendTestNotification(channel);
  await prisma.notificationLog.create({
    data: {
      event: "test",
      channelId: channel.id,
      channelName: channel.name,
      title: "QuizForge 通知测试",
      content: "这是一条测试消息，收到即表示渠道配置成功。",
      status: result.success ? "success" : "failed",
      error: result.success ? null : result.message || null,
    },
  });

  if (!result.success) return fail(result.message || "发送失败");
  return ok({ ok: true });
}
