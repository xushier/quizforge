import { FileCheck2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { CreateExamDialog } from "./create-exam-dialog";
import { ExamDetailLink } from "./exam-detail-link";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function AdminExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requirePageAdmin();
  const query = await searchParams;
  const page = Math.max(1, Number(query.page) || 1);

  const [exams, total] = await Promise.all([
    prisma.exam.findMany({
      select: {
        id: true,
        title: true,
        status: true,
        totalScore: true,
        startAt: true,
        endAt: true,
        _count: { select: { questions: true, participants: true } },
        participants: { select: { status: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.exam.count(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        title="考试管理"
        description="创建正式考试、指定考生、查看交卷进度与成绩统计"
        actions={<CreateExamDialog />}
      />

      {total === 0 ? (
        <EmptyState
          icon={<FileCheck2 />}
          title="还没有正式考试"
          description="点击「创建考试」选择题库与题型，指定参与人员后发布考试"
        />
      ) : (
        <>
          {exams.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 />}
              title="本页没有考试"
              description="页码超出范围，请返回上一页或第一页"
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">考试名称</th>
                    <th className="px-4 py-3 text-left">状态</th>
                    <th className="px-4 py-3 text-left">题目 / 总分</th>
                    <th className="px-4 py-3 text-left">开始时间</th>
                    <th className="px-4 py-3 text-left">交卷进度</th>
                    <th className="px-4 py-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {exams.map((exam) => {
                    const submitted = exam.participants.filter((item) => item.status === "submitted").length;
                    const now = Date.now();
                    let status: { label: string; variant: "success" | "warning" | "secondary" | "default" };
                    if (exam.status === "closed") status = { label: "已关闭", variant: "secondary" };
                    else if (submitted === exam._count.participants && exam._count.participants > 0)
                      status = { label: "已结束", variant: "success" };
                    else if (exam.startAt.getTime() > now) status = { label: "未开始", variant: "warning" };
                    else if (exam.endAt && exam.endAt.getTime() < now && submitted < exam._count.participants)
                      status = { label: "已截止", variant: "secondary" };
                    else status = { label: "进行中", variant: "default" };

                    return (
                      <tr key={exam.id} className="border-t">
                        <td className="px-4 py-3">
                          <a href={`/admin/exams/${exam.id}`} className="font-medium hover:text-primary">
                            {exam.title}
                          </a>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {exam._count.questions} 题 · {exam.totalScore} 分
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{formatDateTime(exam.startAt)}</td>
                        <td className="px-4 py-3">
                          {submitted} / {exam._count.participants}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <ExamDetailLink href={`/admin/exams/${exam.id}`} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>
                共 {total} 场考试，第 {page}/{totalPages} 页
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <a
                    className="rounded-md border px-3 py-1.5 hover:bg-accent"
                    href={`/admin/exams?page=${page - 1}`}
                  >
                    上一页
                  </a>
                )}
                {page < totalPages && (
                  <a
                    className="rounded-md border px-3 py-1.5 hover:bg-accent"
                    href={`/admin/exams?page=${page + 1}`}
                  >
                    下一页
                  </a>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
