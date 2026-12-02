import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const report = await prisma.questionReport.findUnique({ where: { id } });
  if (!report) return fail("纠错记录不存在", 404);

  const body = await readJson<{ status?: string; note?: string }>(request);
  const status = body.status === "pending" ? "pending" : "resolved";

  await prisma.questionReport.update({
    where: { id },
    data: {
      status,
      note: (body.note || "").trim().slice(0, 1000),
      resolvedById: status === "resolved" ? auth.user.id : null,
      resolvedAt: status === "resolved" ? new Date() : null,
    },
  });

  if (status === "resolved") {
    await prisma.notification.create({
      data: {
        userId: report.userId,
        title: "你的题目纠错已处理",
        content: (body.note || "").trim() || "管理员已处理你提交的题目纠错，感谢反馈。",
        type: "report",
        link: "/reports",
      },
    });
  }

  return ok({ ok: true });
}
