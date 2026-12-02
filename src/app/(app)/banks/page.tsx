import Link from "next/link";
import { BookOpenCheck, FileCheck2, Library, ListChecks } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getVisibleBanks } from "@/lib/access";
import { TYPE_LABELS, TYPE_ORDER, type QuestionType } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

export default async function BanksPage() {
  const user = await requirePageUser();
  const banks = await getVisibleBanks(user);

  const counts = banks.length
    ? await prisma.question.groupBy({
        by: ["bankId", "type"],
        where: { bankId: { in: banks.map((bank) => bank.id) }, status: "active" },
        _count: { _all: true },
      })
    : [];

  const countMap = new Map<string, Record<string, number>>();
  for (const item of counts) {
    const record = countMap.get(item.bankId) || {};
    record[item.type] = item._count._all;
    countMap.set(item.bankId, record);
  }

  return (
    <div>
      <PageHeader
        title="题库练习"
        description="选择一个题库开始普通练习或背题模式，也可以组合多个题库进行模拟考试"
        actions={
          <Button variant="outline" asChild>
            <Link href="/mock">
              <FileCheck2 /> 模拟考试
            </Link>
          </Button>
        }
      />

      {banks.length === 0 ? (
        <EmptyState
          icon={<Library />}
          title="暂无可练习的题库"
          description="请联系管理员为你或你所在的分组开放题库权限"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {banks.map((bank) => {
            const bankCounts = countMap.get(bank.id) || {};
            const total = Object.values(bankCounts).reduce((sum, value) => sum + value, 0);
            return (
              <div key={bank.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold">{bank.name}</h3>
                    <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground">
                      {bank.description || "暂无题库描述"}
                    </p>
                  </div>
                  <Badge variant="soft" className="shrink-0">
                    {total} 题
                  </Badge>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {QUESTION_ORDER.filter((type) => bankCounts[type]).map((type) => (
                    <Badge key={type} variant="outline">
                      {TYPE_LABELS[type]} {bankCounts[type]}
                    </Badge>
                  ))}
                  {total === 0 && <span className="text-xs text-muted-foreground">题库暂无可用题目</span>}
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  <Button size="sm" asChild disabled={total === 0}>
                    <Link href={`/banks/${bank.id}`}>
                      <BookOpenCheck /> 开始练习
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild disabled={total === 0}>
                    <Link href={`/banks/${bank.id}?mode=recite`}>
                      <ListChecks /> 背题模式
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const QUESTION_ORDER: QuestionType[] = (Object.keys(TYPE_ORDER) as QuestionType[]).sort(
  (a, b) => TYPE_ORDER[a] - TYPE_ORDER[b]
);
