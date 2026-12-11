import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpenCheck,
  CalendarClock,
  FileCheck2,
  History,
  Library,
  NotebookPen,
  Play,
  Star,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getVisibleBanks } from "@/lib/access";
import { formatDateTime, safeJson, timeAgo } from "@/lib/utils";
import { MODE_LABELS } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { DeleteAttemptButton } from "@/components/delete-attempt-button";

export const dynamic = "force-dynamic";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const [banks, wrongCount, favoriteCount, attempts, participations, notices, unreadCount] =
    await Promise.all([
      getVisibleBanks(user),
      prisma.wrongQuestion.count({ where: { userId: user.id } }),
      prisma.favorite.count({ where: { userId: user.id } }),
      prisma.practiceAttempt.findMany({
        where: { userId: user.id },
        orderBy: { startedAt: "desc" },
        take: 5,
      }),
      prisma.examParticipant.findMany({
        where: { userId: user.id, exam: { status: { not: "closed" } } },
        include: { exam: true },
        orderBy: { exam: { startAt: "asc" } },
        take: 5,
      }),
      prisma.systemNotice.findMany({
        where: {
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);

  const now = Date.now();
  const pendingExams = participations.filter(
    (item) => item.status !== "submitted" && item.exam.startAt.getTime() >= now
  );
  const activeExams = participations.filter(
    (item) => item.status !== "submitted" && item.exam.startAt.getTime() < now
  );
  const upcomingExams = [...activeExams, ...pendingExams].slice(0, 3);

  const bankNames = new Map(banks.map((bank) => [bank.id, bank.name]));
  const latestAttempt = attempts.find((attempt) => attempt.status !== "submitted") ?? attempts[0] ?? null;
  const latestAttemptActive = !!latestAttempt && latestAttempt.status !== "submitted";
  const latestBankName = latestAttempt?.bankId ? bankNames.get(latestAttempt.bankId) : null;
  const latestQuestionCount = latestAttempt
    ? safeJson<string[]>(latestAttempt.questionIds, []).length
    : 0;

  const stats = [
    { href: "/banks", label: "可练习题库", value: banks.length, icon: Library },
    { href: "/wrong-book", label: "错题本", value: wrongCount, icon: NotebookPen },
    { href: "/favorites", label: "我的收藏", value: favoriteCount, icon: Star },
    { href: "/notifications", label: "未读通知", value: unreadCount, icon: Bell },
  ];

  const quickLinks = [
    { href: "/banks", label: "题库练习", icon: Library },
    { href: "/mock", label: "模拟考试", icon: FileCheck2 },
    { href: "/wrong-book", label: "错题本", icon: NotebookPen },
    { href: "/favorites", label: "我的收藏", icon: Star },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="rounded-xl border bg-card p-6 shadow-1">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            你好，{user.displayName}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            从上次停下的地方继续，或用一组短练习保持手感。
          </p>

          <div className="mt-6 rounded-lg border bg-muted/30 p-4">
            {latestAttempt ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={latestAttemptActive ? "warning" : "success"}>
                      {latestAttemptActive ? "进行中" : "已完成"}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {timeAgo(latestAttempt.startedAt)}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-medium">
                    {latestBankName || MODE_LABELS[latestAttempt.mode] || "练习记录"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {latestBankName &&
                      `${MODE_LABELS[latestAttempt.mode] || latestAttempt.mode} · `}
                    {latestQuestionCount} 道题
                    {!latestAttemptActive &&
                      ` · ${latestAttempt.score}/${latestAttempt.totalScore} 分`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link
                      href={
                        latestAttemptActive
                          ? `/practice/session/${latestAttempt.id}`
                          : `/practice/result/${latestAttempt.id}`
                      }
                    >
                      {latestAttemptActive ? (
                        <>
                          <Play /> 继续练习
                        </>
                      ) : (
                        <>
                          查看结果 <ArrowRight />
                        </>
                      )}
                    </Link>
                  </Button>
                  {!latestAttemptActive && latestAttempt.bankId && bankNames.has(latestAttempt.bankId) && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/banks/${latestAttempt.bankId}`}>再练一次</Link>
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">还没有练习记录</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    从一个题库开始，练习进度与错题会自动记录。
                  </p>
                </div>
                <Button asChild size="sm">
                  <Link href="/banks">
                    <BookOpenCheck /> 开始练习
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </section>

        <section className="flex flex-col rounded-xl border bg-card p-5 shadow-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="h-4 w-4 text-primary" /> 近期考试
            </h2>
            <Link
              href="/exams"
              className={`inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground transition-colors duration-fast hover:text-foreground ${focusRing}`}
            >
              全部考试 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {upcomingExams.length === 0 ? (
            <div className="mt-3 flex flex-1 flex-col items-start justify-center rounded-lg border border-dashed px-4 py-6">
              <p className="text-sm font-medium">暂无待参加的考试</p>
              <p className="mt-1 text-xs text-muted-foreground">有新的考试时会在这里提醒你。</p>
            </div>
          ) : (
            <div className="mt-2 flex-1 divide-y divide-border">
              {upcomingExams.map((item) => {
                const started = item.exam.startAt.getTime() <= now;
                return (
                  <Link
                    key={item.id}
                    href={`/exams/${item.examId}`}
                    className={`group flex items-start justify-between gap-3 rounded-lg py-3 transition-colors duration-fast hover:bg-muted/40 motion-reduce:transition-none ${focusRing}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium group-hover:text-primary">
                        {item.exam.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        开始 {formatDateTime(item.exam.startAt)} · 总分 {item.exam.totalScore}
                      </p>
                    </div>
                    <Badge variant={started ? "success" : "warning"} className="shrink-0">
                      {started ? "可参加" : "未开始"}
                    </Badge>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center justify-between gap-3 bg-card p-4 transition-colors duration-fast hover:bg-muted/40 motion-reduce:transition-none ${focusRing}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs text-muted-foreground">{item.label}</span>
                  <span className="mt-0.5 block text-lg font-semibold tabular-nums">{item.value}</span>
                </span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-[color,transform] duration-fast ease-standard group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none" />
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rounded-xl border bg-card shadow-1">
          <div className="flex items-center justify-between gap-2 border-b px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <History className="h-4 w-4 text-primary" /> 最近练习
            </h2>
            <Link
              href="/banks"
              className={`inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground transition-colors duration-fast hover:text-foreground ${focusRing}`}
            >
              去练习 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {attempts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
              <BookOpenCheck className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">还没有练习记录</p>
              <p className="text-xs text-muted-foreground">从题库中选择一个开始练习吧。</p>
              <Button asChild size="sm" className="mt-2">
                <Link href="/banks">去练习</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border p-2 sm:p-3">
              {attempts.map((attempt) => {
                const submitted = attempt.status === "submitted";
                const bankName = attempt.bankId ? bankNames.get(attempt.bankId) : null;
                const questionCount = safeJson<string[]>(attempt.questionIds, []).length;
                return (
                  <div
                    key={attempt.id}
                    className="flex items-center justify-between gap-3 rounded-lg px-3 py-3 transition-colors duration-fast hover:bg-muted/40 motion-reduce:transition-none"
                  >
                    <Link
                      href={
                        submitted
                          ? `/practice/result/${attempt.id}`
                          : `/practice/session/${attempt.id}`
                      }
                      className={`min-w-0 flex-1 rounded ${focusRing}`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {bankName || MODE_LABELS[attempt.mode] || "练习"}
                        </p>
                        {bankName && (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {MODE_LABELS[attempt.mode] || attempt.mode}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {timeAgo(attempt.startedAt)} · {questionCount} 道题
                      </p>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      <Badge variant={submitted ? "success" : "warning"}>
                        {submitted ? `${attempt.score}/${attempt.totalScore} 分` : "进行中"}
                      </Badge>
                      {!submitted && <DeleteAttemptButton attemptId={attempt.id} />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Bell className="h-4 w-4 text-primary" /> 系统公告
              </h2>
              <Link
                href="/notifications"
                className={`inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground transition-colors duration-fast hover:text-foreground ${focusRing}`}
              >
                通知中心 <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {notices.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">暂无公告</p>
            ) : (
              <div className="mt-3 space-y-3">
                {notices.map((notice) => (
                  <div key={notice.id} className="rounded-lg border p-3">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          notice.level === "urgent"
                            ? "destructive"
                            : notice.level === "warning"
                              ? "warning"
                              : notice.level === "success"
                                ? "success"
                                : "soft"
                        }
                      >
                        {notice.level === "urgent"
                          ? "紧急"
                          : notice.level === "warning"
                            ? "重要"
                            : notice.level === "success"
                              ? "通知"
                              : "公告"}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{timeAgo(notice.createdAt)}</span>
                    </div>
                    <p className="mt-2 truncate text-sm font-medium">{notice.title}</p>
                    {notice.content && (
                      <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">
                        {notice.content}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-sm font-semibold">快捷入口</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-2.5 rounded-lg border bg-card px-3 py-3 text-sm transition-colors duration-fast hover:border-primary/40 hover:text-primary motion-reduce:transition-none ${focusRing}`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground transition-colors duration-fast group-hover:text-primary" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
