import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { canManageBank } from "@/lib/access";
import { requirePageStaff } from "@/lib/page";
import { inspectBankQuality, type QualityIssue } from "@/lib/question-quality";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const KIND_LABELS: Record<QualityIssue["kind"], string> = {
  answer_analysis: "答案与解析不一致",
  duplicate: "重复题目",
  conflict: "答案冲突",
  missing_analysis: "缺少解析",
  option: "选项异常",
};

const KIND_ORDER = ["answer_analysis", "duplicate", "conflict", "missing_analysis", "option"] as const;

export default async function BankQualityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ kind?: string }>;
}) {
  const user = await requirePageStaff();
  const { id } = await params;
  const query = await searchParams;
  const bank = await prisma.questionBank.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!bank || !(await canManageBank(user, id))) notFound();

  const report = await inspectBankQuality(id);
  const selectedKind = (KIND_ORDER as readonly string[]).includes(query.kind || "")
    ? (query.kind as QualityIssue["kind"])
    : null;
  const rows = selectedKind ? report.rows.filter((row) => row.issues.some((issue) => issue.kind === selectedKind)) : report.rows;

  return (
    <div>
      <PageHeader
        title={`题目质检 · ${bank.name}`}
        description="检查答案与解析不一致、重复题目、答案冲突、解析缺失与选项异常，帮助在考试前清理题库"
        actions={
          <Button variant="outline" asChild>
            <a href={`/admin/banks/${bank.id}`}>
              <ArrowLeft /> 返回题库
            </a>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <ShieldCheck className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-semibold tabular-nums">{report.total}</p>
              <p className="text-xs text-muted-foreground">题库总题数</p>
            </div>
          </CardContent>
        </Card>
        {KIND_ORDER.map((kind) => (
          <Card key={kind}>
            <CardContent className="flex items-center gap-3 p-4">
              {report.summary[kind] > 0 ? (
                <AlertTriangle className="h-8 w-8 text-amber-500" />
              ) : (
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              )}
              <div>
                <p className="text-2xl font-semibold tabular-nums">{report.summary[kind]}</p>
                <p className="text-xs text-muted-foreground">{KIND_LABELS[kind]}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant={selectedKind ? "outline" : "default"} asChild>
          <a href={`/admin/banks/${bank.id}/quality`}>全部问题 {report.issueCount}</a>
        </Button>
        {KIND_ORDER.map((kind) => (
          <Button key={kind} size="sm" variant={selectedKind === kind ? "default" : "outline"} asChild>
            <a href={`/admin/banks/${bank.id}/quality?kind=${kind}`}>
              {KIND_LABELS[kind]} {report.summary[kind]}
            </a>
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {selectedKind ? `${KIND_LABELS[selectedKind]}（${rows.length} 道）` : `存在问题的题目（${report.issueCount} 道）`}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              <p className="font-medium">{selectedKind ? "该分类下暂无题目" : "未发现明显问题"}</p>
              <p className="text-sm text-muted-foreground">
                {selectedKind ? "可以切换其他分类查看，或返回全部问题" : "仍需人工抽查题目内容与答案的准确性"}
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {rows.map((row) => (
                <div key={row.id} className="px-4 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{TYPE_LABELS[row.type as QuestionType] || row.type}</Badge>
                    {row.status !== "active" && <Badge variant="secondary">已停用</Badge>}
                    {row.issues.map((issue, index) => (
                      <Badge key={index} variant={issue.level === "error" ? "destructive" : "warning"}>
                        {KIND_LABELS[issue.kind]}：{issue.message}
                      </Badge>
                    ))}
                  </div>
                  <p className="mt-2 line-clamp-3 text-sm">{row.content}</p>
                  <div className="mt-2">
                    <Button variant="link" className="h-auto p-0 text-xs" asChild>
                      <a href={`/admin/banks/${bank.id}?focus=${row.id}`}>在题目管理中查看</a>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
