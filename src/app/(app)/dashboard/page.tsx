import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  FileCheck2,
  Library,
  NotebookPen,
  Star,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getVisibleBanks } from "@/lib/access";
import { formatDateTime, safeJson, timeAgo } from "@/lib/utils";
import { MODE_LABELS } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { DeleteAttemptButton } from "@/components/delete-attempt-button";

export const dynamic = "force-dynamic";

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

  return (
    <div>
      <PageHeader
        title={`你好，${user.displayName}`}
        description="欢迎回到学习工作台，继续你的题库练习与考试"
        actions={
          <Button asChild>
            <Link href="/banks">
              <Library /> 开始练习
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="可练习题库" value={banks.length} icon={<Library />} hint="管理员已为你开放" />
        <StatCard title="错题本" value={wrongCount} icon={<NotebookPen />} hint="答错题目自动收录" />
        <StatCard title="我的收藏" value={favoriteCount} icon={<Star />} />
        <StatCard title="未读通知" value={unreadCount} icon={<Bell />} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-primary" /> 待参加考试
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/exams">
                  全部考试 <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {pendingExams.length === 0 && activeExams.length === 0 ? (
                <EmptyState icon={<FileCheck2 />} title="暂无待参加的考试" description="有新的考试时会在这里提醒你" />
              ) : (
                <div className="space-y-3">
                  {[...activeExams, ...pendingExams].map((item) => (
                    <Link
                      key={item.id}
                      href={`/exams/${item.examId}`}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-accent/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.exam.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          开始时间：{formatDateTime(item.exam.startAt)} · 总分 {item.exam.totalScore}
                        </p>
                      </div>
                      <Badge variant={item.exam.startAt.getTime() <= now ? "success" : "warning"}>
                        {item.exam.startAt.getTime() <= now ? "可参加" : "未开始"}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" /> 最近练习
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/banks">
                  继续练习 <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {attempts.length === 0 ? (
                <EmptyState
                  icon={<BookOpenCheck />}
                  title="还没有练习记录"
                  description="从题库中选择一个开始练习吧"
                  action={
                    <Button asChild size="sm">
                      <Link href="/banks">去练习</Link>
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {attempts.map((attempt) => (
                    <div
                      key={attempt.id}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-accent/50"
                    >
                      <Link
                        href={attempt.status === "submitted" ? `/practice/result/${attempt.id}` : `/practice/session/${attempt.id}`}
                        className="min-w-0 flex-1"
                      >
                        <p className="text-sm font-medium">{MODE_LABELS[attempt.mode] || attempt.mode}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {timeAgo(attempt.startedAt)} · {safeJson<string[]>(attempt.questionIds, []).length} 道题
                        </p>
                      </Link>
                      <div className="flex shrink-0 items-center gap-1">
                        <Badge variant={attempt.status === "submitted" ? "success" : "warning"}>
                          {attempt.status === "submitted"
                            ? `${attempt.score}/${attempt.totalScore} 分`
                            : "进行中"}
                        </Badge>
                        {attempt.status !== "submitted" && <DeleteAttemptButton attemptId={attempt.id} />}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" /> 系统公告
              </CardTitle>
            </CardHeader>
            <CardContent>
              {notices.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">暂无公告</p>
              ) : (
                <div className="space-y-3">
                  {notices.map((notice) => (
                    <div key={notice.id} className="rounded-lg border p-3">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            notice.level === "warning" ? "warning" : notice.level === "success" ? "success" : "soft"
                          }
                        >
                          {notice.level === "warning" ? "重要" : notice.level === "success" ? "通知" : "公告"}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{timeAgo(notice.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-sm font-medium">{notice.title}</p>
                      {notice.content && (
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">
                          {notice.content}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>快捷入口</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              {[
                { href: "/banks", label: "题库练习", icon: Library },
                { href: "/mock", label: "模拟考试", icon: FileCheck2 },
                { href: "/wrong-book", label: "错题本", icon: NotebookPen },
                { href: "/favorites", label: "我的收藏", icon: Star },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex flex-col items-center gap-2 rounded-lg border p-3 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <item.icon className="h-5 w-5" />
                  {item.label}
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
