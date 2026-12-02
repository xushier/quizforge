import { prisma } from "@/lib/db";
import { ok, requireApiAdmin } from "@/lib/api";

export async function GET(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "";

  const reports = await prisma.questionReport.findMany({
    where: status ? { status } : {},
    include: {
      question: {
        include: { bank: { select: { id: true, name: true } } },
      },
      user: { select: { id: true, username: true, displayName: true } },
      resolvedBy: { select: { displayName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  return ok({
    items: reports.map((report) => ({
      id: report.id,
      status: report.status,
      reason: report.reason,
      note: report.note,
      createdAt: report.createdAt,
      resolvedAt: report.resolvedAt,
      resolvedByName: report.resolvedBy?.displayName ?? null,
      questionId: report.questionId,
      questionContent: report.question.content,
      questionType: report.question.type,
      bankId: report.question.bankId,
      bankName: report.question.bank.name,
      userName: report.user.displayName,
      username: report.user.username,
    })),
  });
}
