import Link from "next/link";
import { ChevronRight, FileCheck2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { CreateExamDialog } from "./create-exam-dialog";

export const dynamic = "force-dynamic";

export default async function AdminExamsPage() {
  await requirePageAdmin();

  const [exams, banks, groups, users, typeGroups] = await Promise.all([
    prisma.exam.findMany({
      include: {
        _count: { select: { questions: true, participants: true } },
        participants: { select: { status: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.questionBank.findMany({ orderBy: { name: "asc" } }),
    prisma.group.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { status: "active" },
      include: { group: { select: { id: true, name: true } } },
      orderBy: { displayName: "asc" },
    }),
    prisma.question.groupBy({
      by: ["bankId", "type"],
      where: { status: "active" },
      _count: { _all: true },
    }),
  ]);

  const countMap = new Map<string, Record<string, number>>();
  for (const item of typeGroups) {
    const record = countMap.get(item.bankId) || {};
    record[item.type] = item._count._all;
    countMap.set(item.bankId, record);
  }

  return (
    <div>
      <PageHeader
        title="考试管理"
        description="创建正式考试、指定考生、查看交卷进度与成绩统计"
        actions={
          <CreateExamDialog
            banks={banks.map((bank) => ({ id: bank.id, name: bank.name, counts: countMap.get(bank.id) || {} }))}
            groups={groups.map((group) => ({ id: group.id, name: group.name, userCount: group._count.users }))}
            users={users.map((user) => ({
              id: user.id,
              displayName: user.displayName,
              username: user.username,
              groupName: user.group?.name ?? null,
              groupId: user.groupId,
            }))}
          />
        }
      />

      {exams.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 />}
          title="还没有正式考试"
          description="点击「创建考试」选择题库与题型，指定参与人员后发布考试"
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
                      <Link href={`/admin/exams/${exam.id}`} className="font-medium hover:text-primary">
                        {exam.title}
                      </Link>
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
                      <Link
                        href={`/admin/exams/${exam.id}`}
                        className="inline-flex items-center text-xs font-medium text-primary hover:underline"
                      >
                        查看详情 <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
