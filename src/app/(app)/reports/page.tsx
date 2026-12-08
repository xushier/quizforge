import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

export default async function MyReportsPage() {
  const user = await requirePageUser();
  const reports = await prisma.questionReport.findMany({
    where: { userId: user.id },
    include: { question: { include: { bank: { select: { name: true } } } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        title="我的纠错反馈" description="查看你提交的题目纠错及管理员处理进度" />
      {reports.length === 0 ? (
        <EmptyState
          icon={<span className="text-2xl">✓</span>}
          title="暂无纠错记录"
          description="在练习或考试中点击题目右上角的旗帜图标即可提交纠错"
        />
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <div key={report.id} className="rounded-xl border bg-card p-4 shadow-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {TYPE_LABELS[report.question.type as QuestionType] || report.question.type}
                </Badge>
                <Badge variant="secondary">{report.question.bank.name}</Badge>
                <Badge variant={report.status === "resolved" ? "success" : "warning"}>
                  {report.status === "resolved" ? "已处理" : "待处理"}
                </Badge>
                <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(report.createdAt)}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-medium">{report.question.content}</p>
              {report.reason && <p className="mt-2 text-sm text-muted-foreground">反馈内容：{report.reason}</p>}
              {report.note && (
                <p className="mt-2 rounded-md bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
                  管理员回复：{report.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
