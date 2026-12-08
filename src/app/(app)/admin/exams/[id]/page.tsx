import { notFound } from "next/navigation";
import { ArrowLeft, Award, Clock, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { formatDateTime, safeJson } from "@/lib/utils";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ExamConfig } from "@/lib/types";
import { Badge, PageHeader, StatCard } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ExamAdminActions } from "./exam-admin-actions";
import { AutoRefresh } from "./auto-refresh";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  pending: "未开始",
  in_progress: "答题中",
  submitted: "已交卷",
};

const PAGE_SIZE = 50;

export default async function AdminExamDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sort?: string; page?: string }>;
}) {
  await requirePageAdmin();
  const { id } = await params;
  const { sort, page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      banks: { include: { bank: { select: { name: true } } } },
      participants: {
        include: { user: { include: { group: { select: { name: true } } } } },
      },
      _count: { select: { questions: true } },
    },
  });
  if (!exam) notFound();

  const switchRows = await prisma.examEvent.groupBy({
    by: ["userId"],
    where: { examId: id, type: { in: ["hidden", "blur", "fullscreen_exit"] } },
    _count: { _all: true },
  });
  const switchMap = new Map(switchRows.map((row) => [row.userId, row._count._all]));

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });

  const submitted = exam.participants.filter((item) => item.status === "submitted");
  const allSubmitted = exam.participants.length > 0 && submitted.length === exam.participants.length;
  const scores = submitted.map((item) => item.totalScore);
  const average = scores.length > 0 ? scores.reduce((sum, value) => sum + value, 0) / scores.length : 0;
  const highest = scores.length > 0 ? Math.max(...scores) : 0;

  const sortKey = sort && sort !== "total" ? sort : "total";
  const sorted = [...exam.participants].sort((a, b) => {
    const aSubmitted = a.status === "submitted";
    const bSubmitted = b.status === "submitted";
    if (aSubmitted !== bSubmitted) return aSubmitted ? -1 : 1;
    if (sortKey === "total") {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return (a.submittedAt?.getTime() || 0) - (b.submittedAt?.getTime() || 0);
    }
    const aSections = safeJson<Record<string, number>>(a.sectionScores, {});
    const bSections = safeJson<Record<string, number>>(b.sectionScores, {});
    return (bSections[sortKey] || 0) - (aSections[sortKey] || 0);
  });

  // 预计算已交卷考生的排名，避免在每行内重复过滤 + indexOf（O(n²)）。
  const rankMap = new Map<string, number>();
  let submittedRank = 0;
  for (const participant of sorted) {
    if (participant.status === "submitted") rankMap.set(participant.id, ++submittedRank);
  }

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const pageRows = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <PageHeader
        title={exam.title}
        description={exam.description || "考试详情与成绩统计"}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <a href="/admin/exams">
                <ArrowLeft /> 返回列表
              </a>
            </Button>
            <ExamAdminActions examId={exam.id} closed={exam.status === "closed"} />
          </div>
        }
      />

      <AutoRefresh active={!allSubmitted} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="考生人数" value={exam.participants.length} icon={<Users />} />
        <StatCard title="已交卷" value={`${submitted.length} / ${exam.participants.length}`} icon={<Clock />} />
        <StatCard title="平均分" value={average.toFixed(1)} hint={`总分 ${exam.totalScore} 分`} />
        <StatCard title="最高分" value={highest} icon={<Award />} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge variant="outline">开始：{formatDateTime(exam.startAt)}</Badge>
        <Badge variant="outline">时长：{config.duration} 分钟</Badge>
        <Badge variant="outline">题目：{exam._count.questions} 道</Badge>
        <Badge variant="outline">题库：{exam.banks.map((item) => item.bank.name).join("、")}</Badge>
        <Badge variant={exam.status === "closed" ? "secondary" : "success"}>
          {exam.status === "closed" ? "已关闭" : allSubmitted ? "已结束" : "进行中"}
        </Badge>
        {!allSubmitted && (
          <Badge variant="warning">等待 {exam.participants.length - submitted.length} 人交卷，页面每 15 秒自动刷新</Badge>
        )}
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle>成绩表格</CardTitle>
          <div className="flex flex-wrap gap-1.5">
            <Button variant={sortKey === "total" ? "default" : "outline"} size="sm" asChild>
              <a href={`?sort=total`}>按总分</a>
            </Button>
            {config.sections.map((section) => (
              <Button
                key={section.type}
                variant={sortKey === section.type ? "default" : "outline"}
                size="sm"
                asChild
              >
                <a href={`?sort=${section.type}`}>
                  {TYPE_LABELS[section.type as QuestionType]}分
                </a>
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left">排名</th>
                  <th className="px-4 py-3 text-left">考生</th>
                  <th className="px-4 py-3 text-left">分组</th>
                  <th className="px-4 py-3 text-left">状态</th>
                  <th className="px-4 py-3 text-left">总分</th>
                  {config.sections.map((section) => (
                    <th key={section.type} className="px-4 py-3 text-left">
                      {TYPE_LABELS[section.type as QuestionType]}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left">用时</th>
                  <th className="px-4 py-3 text-left">切屏</th>
                  <th className="px-4 py-3 text-left">交卷时间</th>
                </tr>
              </thead>
              <tbody>
                {sorted.length === 0 ? (
                  <tr>
                    <td colSpan={8 + config.sections.length} className="px-4 py-12 text-center text-muted-foreground">
                      暂无考生
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={8 + config.sections.length} className="px-4 py-12 text-center text-muted-foreground">
                      本页没有考生，请返回上一页
                    </td>
                  </tr>
                ) : (
                  pageRows.map((participant) => {
                    const sectionScores = safeJson<Record<string, number>>(participant.sectionScores, {});
                    const isSubmitted = participant.status === "submitted";
                    const rank = isSubmitted ? rankMap.get(participant.id) ?? null : null;
                    const usedSeconds =
                      participant.startedAt && participant.submittedAt
                        ? Math.round((participant.submittedAt.getTime() - participant.startedAt.getTime()) / 1000)
                        : null;
                    return (
                      <tr key={participant.id} className="border-t">
                        <td className="px-4 py-3 font-medium">{rank ?? "-"}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{participant.user.displayName}</p>
                          <p className="text-xs text-muted-foreground">@{participant.user.username}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {participant.user.group?.name || "未分组"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              participant.status === "submitted"
                                ? "success"
                                : participant.status === "in_progress"
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {STATUS_LABELS[participant.status] || participant.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {isSubmitted ? `${participant.totalScore}` : "-"}
                        </td>
                        {config.sections.map((section) => (
                          <td key={section.type} className="px-4 py-3 text-muted-foreground">
                            {isSubmitted ? sectionScores[section.type] ?? 0 : "-"}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {usedSeconds !== null ? `${Math.floor(usedSeconds / 60)} 分 ${usedSeconds % 60} 秒` : "-"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {(() => {
                            const count = switchMap.get(participant.userId) || 0;
                            return count > 0 ? (
                              <Badge variant="warning">{count} 次</Badge>
                            ) : (
                              <span className="text-muted-foreground">0</span>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {participant.submittedAt ? formatDateTime(participant.submittedAt) : "-"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
              <span>
                共 {sorted.length} 名考生，第 {page}/{totalPages} 页
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <a
                    className="rounded-md border px-3 py-1.5 hover:bg-accent"
                    href={`?sort=${sortKey}&page=${page - 1}`}
                  >
                    上一页
                  </a>
                )}
                {page < totalPages && (
                  <a
                    className="rounded-md border px-3 py-1.5 hover:bg-accent"
                    href={`?sort=${sortKey}&page=${page + 1}`}
                  >
                    下一页
                  </a>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
