import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { ReportManager } from "./report-manager";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  await requirePageAdmin();
  const reports = await prisma.questionReport.findMany({
    include: {
      question: { include: { bank: { select: { id: true, name: true } } } },
      user: { select: { username: true, displayName: true } },
      resolvedBy: { select: { displayName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  return (
    <div>
      <PageHeader title="题库纠错" description="查看用户提交的题目纠错，处理并跳转到对应题目进行修改" />
      <ReportManager
        items={reports.map((report) => ({
          id: report.id,
          status: report.status,
          reason: report.reason,
          note: report.note,
          createdAt: report.createdAt.toISOString(),
          resolvedAt: report.resolvedAt?.toISOString() ?? null,
          resolvedByName: report.resolvedBy?.displayName ?? null,
          questionId: report.questionId,
          questionContent: report.question.content,
          questionType: report.question.type,
          bankId: report.question.bankId,
          bankName: report.question.bank.name,
          userName: report.user.displayName,
          username: report.user.username,
        }))}
      />
    </div>
  );
}
