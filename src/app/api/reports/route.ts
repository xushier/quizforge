import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { canAccessBank } from "@/lib/access";

export async function GET() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const reports = await prisma.questionReport.findMany({
    where: { userId: auth.user.id },
    include: {
      question: {
        include: { bank: { select: { id: true, name: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return ok({
    items: reports.map((report) => ({
      id: report.id,
      status: report.status,
      note: report.note,
      reason: report.reason,
      createdAt: report.createdAt,
      resolvedAt: report.resolvedAt,
      questionId: report.questionId,
      questionContent: report.question.content,
      bankId: report.question.bankId,
      bankName: report.question.bank.name,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ questionId?: string; reason?: string }>(request);
  if (!body.questionId) return fail("缺少题目 ID");
  const question = await prisma.question.findUnique({ where: { id: body.questionId } });
  if (!question) return fail("题目不存在", 404);

  const visible = await canAccessBank(auth.user, question.bankId);
  if (!visible) return fail("无权访问该题目", 403);

  const pending = await prisma.questionReport.findFirst({
    where: { questionId: question.id, userId: auth.user.id, status: "pending" },
  });
  if (pending) return ok({ id: pending.id, duplicated: true });

  const report = await prisma.questionReport.create({
    data: {
      questionId: question.id,
      userId: auth.user.id,
      reason: (body.reason || "").trim().slice(0, 1000),
    },
  });

  const admins = await prisma.user.findMany({ where: { role: "admin", status: "active" }, select: { id: true } });
  if (admins.length > 0) {
    await prisma.notification.createMany({
      data: admins.map((admin) => ({
        userId: admin.id,
        title: "收到新的题目纠错",
        content: `${auth.user.displayName} 反馈题目可能有误：${question.content.slice(0, 60)}`,
        type: "report",
        link: `/admin/reports`,
      })),
    });
  }

  return ok({ id: report.id, duplicated: false });
}
