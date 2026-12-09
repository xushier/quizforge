import { ChevronRight, FolderOpen, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { getBankCoveredUserCounts } from "@/lib/access";
import { requirePageStaff } from "@/lib/page";
import { formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CreateBankButton } from "./create-bank-button";
import { ImportBankArchiveButton } from "./import-bank-archive";

export const dynamic = "force-dynamic";

export default async function AdminBanksPage() {
  const user = await requirePageStaff();
  const banks = await prisma.questionBank.findMany({
    where: user.role === "admin" ? {} : { userGrants: { some: { userId: user.id } } },
    include: {
      _count: { select: { questions: true, groupGrants: true, userGrants: true, documents: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const coveredUserCounts = await getBankCoveredUserCounts(banks.map((bank) => bank.id));

  return (
    <div>
      <PageHeader
        title="题库管理"
        description="创建题库、录入题目、AI 提取、知识库解析与授权管理"
        actions={
          <div className="flex flex-wrap gap-2">
            <ImportBankArchiveButton />
            <CreateBankButton />
          </div>
        }
      />

      {banks.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="还没有题库"
          description="点击「新建题库」创建第一个题库，然后通过手动录入、模板导入或 AI 提取添加题目"
          action={
            <CreateBankButton />
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {banks.map((bank) => (
            <a
              key={bank.id}
              href={`/admin/banks/${bank.id}`}
              className="group rounded-xl border bg-card p-5 shadow-1 transition-colors hover:border-primary/50"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="truncate text-base font-semibold group-hover:text-primary">{bank.name}</h3>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground">
                {bank.description || "暂无描述"}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge variant="soft">{bank._count.questions} 题</Badge>
                <Badge variant="outline">{bank._count.documents} 个知识文档</Badge>
                <Badge variant="outline">
                  {bank._count.groupGrants} 组 / {coveredUserCounts.get(bank.id) ?? 0} 人授权
                </Badge>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">创建于 {formatDateTime(bank.createdAt)}</p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
