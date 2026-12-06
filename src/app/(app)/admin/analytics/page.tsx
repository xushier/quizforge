import { requirePageStaff } from "@/lib/page";
import { getAnalyticsOverview } from "@/lib/analytics";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { Badge, PageHeader, StatCard } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function AccuracyBar({ value }: { value: number }) {
  const color = value >= 80 ? "bg-emerald-500" : value >= 60 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex min-w-28 items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <span className="w-12 text-right text-xs tabular-nums">{value}%</span>
    </div>
  );
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string; minAnswered?: string }>;
}) {
  await requirePageStaff();
  const query = await searchParams;
  const minAnswered = Math.max(1, Math.min(50, Number(query.minAnswered) || 3));
  const data = await getAnalyticsOverview(query.examId, minAnswered);

  const weakUsers = data.users.filter((item) => item.accuracy < 60).slice(0, 30);
  const weakGroups = data.groups.filter((item) => item.accuracy < 70).slice(0, 20);

  return (
    <div>
      <PageHeader
        title="学情分析"
        description="基于已提交的练习与考试记录，分析题目质量、薄弱题型与成绩趋势"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="练习记录" value={data.totals.practiceAttempts} hint="统计范围内最近记录" />
        <StatCard title="考试提交" value={data.totals.examSubmissions} />
        <StatCard title="有效作答" value={data.totals.answered} hint="仅统计已作答小题" />
        <StatCard title="题目数" value={data.questions.length} hint={`作答数 ≥ ${minAnswered}`} />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>考试趋势（最近 30 个活跃日）</CardTitle>
        </CardHeader>
        <CardContent>
          {data.trend.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无数据</p>
          ) : (
            <div className="space-y-2">
              {data.trend.map((point) => (
                <div key={point.date} className="flex items-center gap-3 text-xs">
                  <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{point.date}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${point.avgRate}%` }} />
                  </div>
                  <span className="w-14 text-right tabular-nums">{point.avgRate}%</span>
                  <span className="w-28 text-right text-muted-foreground">
                    练习 {point.attempts} · 考试 {point.examSubmissions}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>题目正确率排行（由低到高）</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.questions.length === 0 ? (
            <p className="px-4 py-8 text-sm text-muted-foreground">暂无足够作答数据</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">题目</th>
                    <th className="px-4 py-3 text-left">题型</th>
                    <th className="px-4 py-3 text-left">题库</th>
                    <th className="px-4 py-3 text-left">作答</th>
                    <th className="px-4 py-3 text-left">正确率</th>
                  </tr>
                </thead>
                <tbody>
                  {data.questions.slice(0, 50).map((item) => (
                    <tr key={item.questionId} className="border-t">
                      <td className="max-w-[420px] px-4 py-3">
                        <p className="line-clamp-2">{item.content}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {TYPE_LABELS[item.type as QuestionType] || item.type}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{item.bankName}</td>
                      <td className="px-4 py-3 tabular-nums text-muted-foreground">
                        {item.correct}/{item.answered}
                      </td>
                      <td className="px-4 py-3">
                        <AccuracyBar value={item.accuracy} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle>试题区分度</CardTitle>
          <form method="get" className="flex flex-wrap items-center gap-2">
            <select
              name="examId"
              defaultValue={data.selectedExamId}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="">选择考试</option>
              {data.exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title}
                </option>
              ))}
            </select>
            <input
              type="number"
              name="minAnswered"
              min={1}
              max={50}
              defaultValue={minAnswered}
              className="h-9 w-20 rounded-md border bg-background px-3 text-sm"
              title="最少作答数"
            />
            <Button type="submit" size="sm" variant="outline">
              查看
            </Button>
          </form>
        </CardHeader>
        <CardContent className="p-0">
          {data.discrimination.length === 0 ? (
            <p className="px-4 py-8 text-sm text-muted-foreground">
              该考试暂无足够提交记录（至少 2 人）用于计算区分度
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">题目</th>
                    <th className="px-4 py-3 text-left">题型</th>
                    <th className="px-4 py-3 text-left">前 27% 正确率</th>
                    <th className="px-4 py-3 text-left">后 27% 正确率</th>
                    <th className="px-4 py-3 text-left">区分度</th>
                  </tr>
                </thead>
                <tbody>
                  {data.discrimination.slice(0, 50).map((item) => (
                    <tr key={item.questionId} className="border-t">
                      <td className="max-w-[420px] px-4 py-3">
                        <p className="line-clamp-2">{item.content}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {TYPE_LABELS[item.type as QuestionType] || item.type}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{item.topRate}%</td>
                      <td className="px-4 py-3 tabular-nums">{item.bottomRate}%</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            item.discrimination < 0 ? "destructive" : item.discrimination < 0.2 ? "warning" : "success"
                          }
                        >
                          {item.discrimination.toFixed(1)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t px-4 py-3 text-xs text-muted-foreground">
            区分度 = 高分组正确率 − 低分组正确率；为负说明高分组反而更易答错，题目可能存在答案或表述问题。
          </p>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>用户薄弱题型（正确率低于 60%）</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <WeakTable rows={weakUsers} emptyText="暂无薄弱记录" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>分组薄弱题型（正确率低于 70%）</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <WeakTable rows={weakGroups} emptyText="暂无薄弱记录" groupMode />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function WeakTable({
  rows,
  emptyText,
  groupMode,
}: {
  rows: Array<{
    key: string;
    name: string;
    groupName: string;
    type: string;
    answered: number;
    correct: number;
    accuracy: number;
  }>;
  emptyText: string;
  groupMode?: boolean;
}) {
  if (rows.length === 0) return <p className="px-4 py-8 text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-3 text-left">{groupMode ? "分组" : "用户"}</th>
            {!groupMode && <th className="px-4 py-3 text-left">分组</th>}
            <th className="px-4 py-3 text-left">题型</th>
            <th className="px-4 py-3 text-left">作答</th>
            <th className="px-4 py-3 text-left">正确率</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t">
              <td className="px-4 py-3">{row.name}</td>
              {!groupMode && <td className="px-4 py-3 text-muted-foreground">{row.groupName}</td>}
              <td className="px-4 py-3 text-muted-foreground">
                {TYPE_LABELS[row.type as QuestionType] || row.type}
              </td>
              <td className="px-4 py-3 tabular-nums text-muted-foreground">
                {row.correct}/{row.answered}
              </td>
              <td className="px-4 py-3">
                <AccuracyBar value={row.accuracy} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
