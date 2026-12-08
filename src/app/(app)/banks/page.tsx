import Link from "next/link";
import { BookOpenCheck, FileCheck2, Library, ListChecks } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getVisibleBanks } from "@/lib/access";
import { TYPE_LABELS, TYPE_ORDER, type QuestionType } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, StatStrip } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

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

  const bankTotals = new Map(
    banks.map((bank) => {
      const bankCounts = countMap.get(bank.id) || {};
      return [bank.id, Object.values(bankCounts).reduce((sum, value) => sum + value, 0)] as const;
    })
  );
  const totalQuestions = [...bankTotals.values()].reduce((sum, value) => sum + value, 0);
  const typeCoverage = new Set(counts.map((item) => item.type)).size;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            选择题库开始练习
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            按题型查看可用题目，进入题库后可选择普通练习或背题模式，也可以组合多个题库进行模拟考试。
          </p>
        </div>
        <Button variant="outline" asChild className="w-fit shrink-0">
          <Link href="/mock">
            <FileCheck2 /> 模拟考试
          </Link>
        </Button>
      </header>

      {banks.length === 0 ? (
        <EmptyState
          icon={<Library />}
          title="暂无可练习的题库"
          description="请联系管理员为你或你所在的分组开放题库权限"
        />
      ) : (
        <>
          <StatStrip
            items={[
              { label: "可练习题库", value: banks.length },
              { label: "可用题目", value: totalQuestions },
              { label: "题型覆盖", value: `${typeCoverage} 类` },
            ]}
          />

          <section
            className="overflow-hidden rounded-xl border bg-card shadow-1"
            aria-labelledby="bank-list-heading"
          >
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3.5 sm:px-5">
              <h2 id="bank-list-heading" className="text-sm font-semibold">
                全部题库
              </h2>
              <span className="text-xs text-muted-foreground">{banks.length} 个题库</span>
            </div>

            <ul className="divide-y divide-border">
              {banks.map((bank) => {
                const bankCounts = countMap.get(bank.id) || {};
                const total = bankTotals.get(bank.id) ?? 0;
                return (
                  <li
                    key={bank.id}
                    className="grid gap-3 px-4 py-4 transition-colors duration-fast hover:bg-muted/30 motion-reduce:transition-none sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)_auto] lg:items-center lg:gap-6"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
                        <Library className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">
                          <Link
                            href={`/banks/${bank.id}`}
                            className={`rounded transition-colors duration-fast hover:text-primary motion-reduce:transition-none ${focusRing}`}
                          >
                            {bank.name}
                          </Link>
                        </h3>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {bank.description || "暂无题库描述"}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 lg:hidden">
                          <TypeBadges counts={bankCounts} />
                        </div>
                      </div>
                    </div>

                    <div className="hidden flex-wrap items-center gap-1.5 lg:flex">
                      <TypeBadges counts={bankCounts} />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-xs text-muted-foreground">
                        <span className="text-base font-semibold tabular-nums text-foreground">
                          {total}
                        </span>{" "}
                        题
                      </span>
                      <div className="flex flex-wrap gap-2">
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
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function TypeBadges({ counts }: { counts: Record<string, number> }) {
  const entries = QUESTION_ORDER.filter((type) => counts[type]);
  if (entries.length === 0) {
    return <span className="text-xs text-muted-foreground">题库暂无可用题目</span>;
  }
  return (
    <>
      {entries.map((type) => (
        <Badge key={type} variant="outline">
          {TYPE_LABELS[type]} {counts[type]}
        </Badge>
      ))}
    </>
  );
}

const QUESTION_ORDER: QuestionType[] = (Object.keys(TYPE_ORDER) as QuestionType[]).sort(
  (a, b) => TYPE_ORDER[a] - TYPE_ORDER[b]
);
