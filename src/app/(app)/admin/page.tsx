import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpenCheck,
  ClipboardList,
  FileCheck2,
  Flag,
  Library,
  Megaphone,
  Settings,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageStaff } from "@/lib/page";
import { formatDateTime } from "@/lib/utils";
import { Badge, PageHeader, StatCard } from "@/components/ui/misc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const user = await requirePageStaff();
  if (user.role === "bank_admin") redirect("/admin/banks");

  const [
    userCount,
    activeUserCount,
    groupCount,
    bankCount,
    questionCount,
    examCount,
    pendingReportCount,
    pendingReports,
    recentExams,
    recentNotices,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: "active" } }),
    prisma.group.count(),
    prisma.questionBank.count(),
    prisma.question.count({ where: { status: "active" } }),
    prisma.exam.count(),
    prisma.questionReport.count({ where: { status: "pending" } }),
    prisma.questionReport.findMany({
      where: { status: "pending" },
      include: {
        user: { select: { displayName: true } },
        question: { select: { id: true, content: true, bankId: true, bank: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.exam.findMany({
      include: {
        _count: { select: { questions: true, participants: true } },
        participants: { select: { status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.systemNotice.findMany({ orderBy: { createdAt: "desc" }, take: 4 }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="管理概览" description="系统运行数据、待办事项与快捷入口" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="用户"
          value={userCount}
          hint={`${activeUserCount} 个启用账号 · ${groupCount} 个分组`}
          icon={<Users />}
        />
        <StatCard
          title="题库与题目"
          value={`${bankCount} / ${questionCount}`}
          hint="题库数量 / 有效题目"
          icon={<Library />}
        />
        <StatCard
          title="正式考试"
          value={examCount}
          hint="含进行中与已结束考试"
          icon={<ClipboardList />}
        />
        <StatCard
          title="待处理纠错"
          value={pendingReportCount}
          hint={pendingReportCount > 0 ? "请及时处理用户反馈" : "暂无待处理反馈"}
          icon={<Flag />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">最近考试</CardTitle>
              <CardDescription>查看交卷进度与成绩统计</CardDescription>
            </div>
            <Link
              href="/admin/exams"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              全部考试 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentExams.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                还没有考试，前往「考试管理」创建第一场考试
              </p>
            ) : (
              <div className="space-y-3">
                {recentExams.map((exam) => {
                  const submitted = exam.participants.filter((item) => item.status === "submitted").length;
                  return (
                    <Link
                      key={exam.id}
                      href={`/admin/exams/${exam.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors hover:border-primary/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{exam.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {exam._count.questions} 题 · 总分 {exam.totalScore} · 开始 {formatDateTime(exam.startAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={submitted === exam._count.participants && exam._count.participants > 0 ? "success" : "soft"}>
                          {submitted}/{exam._count.participants} 交卷
                        </Badge>
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">待处理纠错</CardTitle>
              <CardDescription>用户反馈的疑似错题</CardDescription>
            </div>
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              处理 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {pendingReports.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">暂无待处理反馈</p>
            ) : (
              <div className="space-y-3">
                {pendingReports.map((report) => (
                  <Link
                    key={report.id}
                    href={`/admin/banks/${report.question.bankId}?focus=${report.questionId}`}
                    className="block rounded-lg border px-3 py-2.5 transition-colors hover:border-primary/50"
                  >
                    <p className="line-clamp-2 text-sm">{report.question.content}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {report.question.bank.name} · {report.user.displayName} · {formatDateTime(report.createdAt)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">快捷操作</CardTitle>
            <CardDescription>常用管理入口</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            {[
              { href: "/admin/banks", label: "新建题库", icon: Library },
              { href: "/admin/exams", label: "创建考试", icon: FileCheck2 },
              { href: "/admin/users", label: "用户与分组", icon: Users },
              { href: "/admin/notifications", label: "通知配置", icon: Megaphone },
              { href: "/admin/settings", label: "系统设置", icon: Settings },
              { href: "/admin/reports", label: "题库纠错", icon: Flag },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors hover:border-primary/50 hover:text-primary"
                >
                  <Icon className="h-4 w-4" /> {item.label}
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">最近公告</CardTitle>
              <CardDescription>用户工作台展示的公告</CardDescription>
            </div>
            <Link
              href="/admin/notifications"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              管理公告 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentNotices.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                暂无公告，可在「通知配置 → 系统公告」中发布
              </p>
            ) : (
              <div className="space-y-3">
                {recentNotices.map((notice) => (
                  <div key={notice.id} className="rounded-lg border px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{notice.title}</span>
                      <Badge variant="outline">{formatDateTime(notice.createdAt)}</Badge>
                    </div>
                    {notice.content && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{notice.content}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-3 pt-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-medium">开箱即用的开源题库系统</p>
              <p className="text-xs text-muted-foreground">
                查看版本信息、更新记录与项目地址
              </p>
            </div>
          </div>
          <Link
            href="/about"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            关于 QuizForge <ArrowRight className="h-4 w-4" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
