import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarClock, ChevronRight, FileCheck2, Timer } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { formatDateTime, safeJson } from "@/lib/utils";
import { Badge, EmptyState, StatStrip } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import type { ExamConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

type ExamRowData = {
  id: string;
  examId: string;
  title: string;
  description: string;
  statusBadge: ReactNode;
  startAt: Date;
  endAt: Date | null;
  duration: number;
  questionCount: number;
  totalScore: number;
  started: boolean;
  closed: boolean;
  submitted: boolean;
  inProgress: boolean;
};

export default async function ExamsPage() {
  const user = await requirePageUser();
  const participations = await prisma.examParticipant.findMany({
    where: { userId: user.id },
    include: { exam: true },
    orderBy: { exam: { startAt: "desc" } },
  });

  const now = Date.now();

  const rows: ExamRowData[] = participations.map((item) => {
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

    let statusBadge: ReactNode = null;
    if (submitted) statusBadge = <Badge variant="success">已交卷 · {item.totalScore} 分</Badge>;
    else if (inProgress) statusBadge = <Badge variant="warning">答题中</Badge>;
    else if (closed) statusBadge = <Badge variant="secondary">已结束</Badge>;
    else if (started) statusBadge = <Badge variant="success">可参加</Badge>;
    else statusBadge = <Badge variant="warning">未开始</Badge>;

    return {
      id: item.id,
      examId: exam.id,
      title: exam.title,
      description: exam.description,
      statusBadge,
      startAt: exam.startAt,
      endAt: exam.endAt,
      duration: config.duration,
      questionCount: config.sections.reduce((sum, section) => sum + section.count, 0),
      totalScore: exam.totalScore,
      started,
      closed,
      submitted,
      inProgress,
    };
  });

  const pendingRows = rows
    .filter((row) => !row.submitted && !row.closed)
    .sort((a, b) => {
      const rank = (row: ExamRowData) => (row.inProgress ? 0 : row.started ? 1 : 2);
      return rank(a) - rank(b) || a.startAt.getTime() - b.startAt.getTime();
    });
  const finishedRows = rows
    .filter((row) => row.submitted || row.closed)
    .sort((a, b) => b.startAt.getTime() - a.startAt.getTime());

  const summary = [
    { label: "全部考试", value: rows.length },
    { label: "待参加", value: pendingRows.length },
    { label: "答题中", value: rows.filter((row) => row.inProgress).length },
    { label: "已交卷", value: rows.filter((row) => row.submitted).length },
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          考试安排与成绩
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          查看管理员安排的正式考试，按时参加并交卷；已交卷的考试可在此查看成绩。
        </p>
      </header>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 />}
          title="暂无考试安排"
          description="管理员创建考试并指定你参加后，会在这里显示"
        />
      ) : (
        <>
          <StatStrip items={summary} />

          {pendingRows.length > 0 && (
            <ExamList id="exams-pending" title="待参加" rows={pendingRows} />
          )}
          {finishedRows.length > 0 && (
            <ExamList id="exams-finished" title="已结束" rows={finishedRows} />
          )}
        </>
      )}
    </div>
  );
}

function ExamList({
  id,
  title,
  rows,
}: {
  id: string;
  title: string;
  rows: ExamRowData[];
}) {
  return (
    <section
      className="overflow-hidden rounded-xl border bg-card shadow-1"
      aria-labelledby={`${id}-heading`}
    >
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3.5 sm:px-5">
        <h2 id={`${id}-heading`} className="text-sm font-semibold">
          {title}
        </h2>
        <span className="text-xs text-muted-foreground">{rows.length} 场考试</span>
      </div>
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li
            key={row.id}
            className="grid gap-3 px-4 py-4 transition-colors duration-fast hover:bg-muted/30 motion-reduce:transition-none sm:px-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-6"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
                <FileCheck2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h3 className="min-w-0 max-w-full truncate text-sm font-semibold">
                    <Link
                      href={`/exams/${row.examId}`}
                      className={`rounded transition-colors duration-fast hover:text-primary motion-reduce:transition-none ${focusRing}`}
                    >
                      {row.title}
                    </Link>
                  </h3>
                  {row.statusBadge}
                </div>
                {row.description && (
                  <p className="mt-0.5 line-clamp-1 text-xs leading-relaxed text-muted-foreground">
                    {row.description}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5" /> {formatDateTime(row.startAt)}
                    {row.endAt ? ` 至 ${formatDateTime(row.endAt)}` : ""}
                  </span>
                  <span className="flex items-center gap-1">
                    <Timer className="h-3.5 w-3.5" /> {row.duration} 分钟
                  </span>
                  <span>总分 {row.totalScore} 分</span>
                  <span>{row.questionCount} 道题</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {row.submitted ? (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/exams/${row.examId}/result`}>
                    查看结果 <ChevronRight />
                  </Link>
                </Button>
              ) : (
                <Button size="sm" asChild>
                  <Link href={`/exams/${row.examId}`}>
                    {row.inProgress ? "继续答题" : "查看考试"} <ChevronRight />
                  </Link>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
