import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarClock, Info, Timer } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { formatDateTime } from "@/lib/utils";
import { safeJson } from "@/lib/utils";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ExamConfig } from "@/lib/types";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StartExamButton } from "./start-exam-button";

export const dynamic = "force-dynamic";

export default async function ExamDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      banks: { include: { bank: { select: { id: true, name: true } } } },
      participants: { where: { userId: user.id } },
      _count: { select: { questions: true } },
    },
  });
  if (!exam) notFound();
  const participant = exam.participants[0];
  if (!participant) {
    return (
      <div>
        <PageHeader title="无权参加" description="你不在本次考试的参与名单中" />
        <Button variant="outline" asChild>
          <Link href="/exams">
            <ArrowLeft /> 返回考试中心
          </Link>
        </Button>
      </div>
    );
  }
  if (participant.status === "submitted") redirect(`/exams/${exam.id}/result`);

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });
  const now = Date.now();
  const startPassed = exam.startAt.getTime() <= now;
  const entryClosed = !!exam.endAt && exam.endAt.getTime() < now;
  const closed = exam.status === "closed" || entryClosed;
  const inProgress = participant.status === "in_progress";

  return (
    <div>
      <PageHeader
        title={exam.title}
        description={exam.description || "请仔细阅读考试说明后开始答题"}
        actions={
          <Button variant="outline" asChild>
            <Link href="/exams">
              <ArrowLeft /> 返回考试中心
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader>
            <CardTitle>考试说明</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">
                <CalendarClock className="mr-1 h-3 w-3" /> {formatDateTime(exam.startAt)}
              </Badge>
              <Badge variant="outline">
                <Timer className="mr-1 h-3 w-3" /> {config.duration} 分钟
              </Badge>
              <Badge variant="outline">总分 {exam.totalScore} 分</Badge>
              <Badge variant="outline">{exam._count.questions} 道题</Badge>
              <Badge variant={config.allowEarlySubmit ? "success" : "warning"}>
                {config.allowEarlySubmit ? "允许提前交卷" : "不可提前交卷"}
              </Badge>
            </div>

            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left">题型</th>
                    <th className="px-4 py-2 text-left">数量</th>
                    <th className="px-4 py-2 text-left">每题分值</th>
                    <th className="px-4 py-2 text-left">小计</th>
                  </tr>
                </thead>
                <tbody>
                  {config.sections.map((section) => (
                    <tr key={section.type} className="border-t">
                      <td className="px-4 py-2">{TYPE_LABELS[section.type as QuestionType] || section.type}</td>
                      <td className="px-4 py-2">{section.count}</td>
                      <td className="px-4 py-2">{section.score}</td>
                      <td className="px-4 py-2">{section.count * section.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <Info className="h-4 w-4" /> 注意事项
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>开始考试后将自动全屏并开始倒计时，计时结束会自动交卷。</li>
                <li>考试过程中可以标记、收藏、纠错，并可通过答题卡快速跳转题目。</li>
                <li>交卷后不可修改答案，请确认后再提交。</li>
                <li>答题内容会自动保存，刷新页面不会丢失已作答内容。</li>
                {exam.endAt && <li>最晚入场时间：{formatDateTime(exam.endAt)}，逾期不可开始考试。</li>}
              </ul>
            </div>

            {(exam.banks || []).length > 0 && (
              <div className="text-sm text-muted-foreground">
                题库来源：{exam.banks.map((item) => item.bank.name).join("、")}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>考试状态</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border p-4 text-center">
              {inProgress ? (
                <>
                  <p className="text-sm text-muted-foreground">你有一场考试正在进行</p>
                  <p className="mt-1 text-lg font-semibold text-primary">继续完成答题</p>
                </>
              ) : closed ? (
                <>
                  <p className="text-sm text-muted-foreground">考试已结束或关闭</p>
                  <p className="mt-1 text-lg font-semibold">不可参加</p>
                </>
              ) : !startPassed ? (
                <>
                  <p className="text-sm text-muted-foreground">考试尚未开始</p>
                  <p className="mt-1 text-lg font-semibold">{formatDateTime(exam.startAt)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">请在开始后进入考试</p>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">考试已开放</p>
                  <p className="mt-1 text-lg font-semibold text-emerald-600 dark:text-emerald-400">可以开始答题</p>
                </>
              )}
            </div>

            {!closed && startPassed && <StartExamButton examId={exam.id} label={inProgress ? "继续考试" : "开始考试"} />}
            {!closed && !startPassed && (
              <Button className="w-full" disabled>
                等待考试开始
              </Button>
            )}
            {closed && (
              <Button className="w-full" variant="secondary" disabled>
                考试已结束
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
