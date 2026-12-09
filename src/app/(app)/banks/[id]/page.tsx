import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { canAccessBank } from "@/lib/access";
import { getSettings } from "@/lib/settings";
import { TYPE_LABELS, TYPE_ORDER, type QuestionType } from "@/lib/constants";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PracticeConfigForm } from "./practice-config-form";

export const dynamic = "force-dynamic";

export default async function BankPracticePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await requirePageUser();
  const { id } = await params;
  const query = await searchParams;

  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) notFound();
  if (!(await canAccessBank(user, bank.id))) redirect("/banks");

  const [groups, settings] = await Promise.all([
    prisma.question.groupBy({
      by: ["type"],
      where: { bankId: id, status: "active" },
      _count: { _all: true },
    }),
    getSettings(),
  ]);

  const counts = Object.fromEntries(groups.map((item) => [item.type, item._count._all])) as Record<string, number>;
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    return (
      <div>
        <PageHeader title={bank.name} description="该题库暂无可用题目" />
        <Button variant="outline" asChild>
          <Link href="/banks">
            <ArrowLeft /> 返回题库列表
          </Link>
        </Button>
      </div>
    );
  }

  const initialMode = query.mode === "recite" ? "recite" : "practice";

  return (
    <div>
      <PageHeader
        title={bank.name}
        description={bank.description || "选择题库的练习模式与组卷参数"}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/banks">
                <ArrowLeft /> 返回
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/mock?bank=${bank.id}`}>
                <FileCheck2 /> 用该题库模拟考试
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>题库概览</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(TYPE_ORDER) as QuestionType[])
                .sort((a, b) => TYPE_ORDER[a] - TYPE_ORDER[b])
                .map((type) => (
                  <Badge key={type} variant="outline">
                    {TYPE_LABELS[type]}：{counts[type] || 0}
                  </Badge>
                ))}
            </div>
            <p className="text-sm text-muted-foreground">共 {total} 道可用题目</p>
            <div className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">练习说明</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>普通模式不会直接显示答案，可逐题检查并查看解析。</li>
                <li>背题模式会直接展示答案与解析，适合快速记忆。</li>
                <li>答错的题目会自动进入错题本，可在错题本中复习。</li>
                <li>收藏与纠错在两种模式下均可使用。</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        <PracticeConfigForm
          bankId={bank.id}
          defaultCount={Number(settings["practice.defaultCount"] || 30)}
          defaultShuffleQuestions={settings["practice.defaultShuffleQuestions"] !== "false"}
          defaultShuffleOptions={settings["practice.defaultShuffleOptions"] !== "false"}
          defaultInstantFeedback={settings["practice.instantFeedback"] !== "false"}
          initialMode={initialMode}
          typeCounts={counts}
        />
      </div>
    </div>
  );
}
