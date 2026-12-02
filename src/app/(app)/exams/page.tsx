import Link from "next/link";
import { CalendarClock, ChevronRight, FileCheck2, Timer } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ExamConfig } from "@/lib/types";
import { safeJson } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const user = await requirePageUser();
  const participations = await prisma.examParticipant.findMany({
    where: { userId: user.id },
    include: { exam: true },
    orderBy: { exam: { startAt: "desc" } },
  });

  const now = Date.now();

  return (
    <div>
      <PageHeader title="考试中心" description="查看管理员安排的正式考试，按时参加并交卷" />

      {participations.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 />}
          title="暂无考试安排"
          description="管理员创建考试并指定你参加后，会在这里显示"
        />
      ) : (
        <div className="space-y-4">
          {participations.map((item) => {
            const exam = item.exam;
            const config = safeJson<ExamConfig>(exam.config, {
              sections: [],
              duration: 60,
              allowEarlySubmit: true,
              shuffleOptions: false,
            });
            const started = exam.startAt.getTime() <= now;
            const closed = exam.status === "closed" || (exam.endAt ? exam.endAt.getTime() < now : false);
            const submitted = item.status === "submitted";
            const inProgress = item.status === "in_progress";

            let statusBadge: React.ReactNode = null;
            if (submitted) statusBadge = <Badge variant="success">已交卷 · {item.totalScore} 分</Badge>;
            else if (inProgress) statusBadge = <Badge variant="warning">答题中</Badge>;
            else if (closed) statusBadge = <Badge variant="secondary">已结束</Badge>;
            else if (started) statusBadge = <Badge variant="success">可参加</Badge>;
            else statusBadge = <Badge variant="warning">未开始</Badge>;

            return (
              <Card key={item.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{exam.title}</h3>
                      {statusBadge}
                    </div>
                    {exam.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{exam.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" /> {formatDateTime(exam.startAt)}
                        {exam.endAt ? ` 至 ${formatDateTime(exam.endAt)}` : ""}
                      </span>
                      <span className="flex items-center gap-1">
                        <Timer className="h-3.5 w-3.5" /> {config.duration} 分钟
                      </span>
                      <span>总分 {exam.totalScore} 分</span>
                      <span>{config.sections.reduce((sum, section) => sum + section.count, 0)} 道题</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {submitted ? (
                      <Button variant="outline" asChild>
                        <Link href={`/exams/${exam.id}/result`}>
                          查看结果 <ChevronRight />
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild>
                        <Link href={`/exams/${exam.id}`}>
                          {inProgress ? "继续答题" : "查看考试"} <ChevronRight />
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
