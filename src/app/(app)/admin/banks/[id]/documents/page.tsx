import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageStaff } from "@/lib/page";
import { canManageBank } from "@/lib/access";
import { getSettings } from "@/lib/settings";
import { analysisScopeWhere } from "@/lib/ai-jobs";
import { PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { DocumentsPanel } from "./documents-panel";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageStaff();
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank || !(await canManageBank(user, id))) notFound();

  const [documents, emptyAnalysisCount, settings] = await Promise.all([
    prisma.knowledgeDocument.findMany({
      where: { bankId: id },
      include: { _count: { select: { chunks: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.question.count({ where: analysisScopeWhere(id, "missing") }),
    getSettings(),
  ]);

  return (
    <div>
      <PageHeader
        title={`知识库 · ${bank.name}`}
        description="上传题库相关知识文档，AI 会基于文档内容为题目生成或重新生成解析"
        actions={
          <Button variant="outline" asChild>
            <Link href={`/admin/banks/${bank.id}`}>
              <ArrowLeft /> 返回题库
            </Link>
          </Button>
        }
      />
      <DocumentsPanel
        bankId={bank.id}
        documents={documents.map((document) => ({
          id: document.id,
          name: document.name,
          size: document.size,
          chunkCount: document._count.chunks,
          createdAt: document.createdAt.toISOString(),
        }))}
        aiReady={Boolean(settings["ai.apiKey"])}
        emptyAnalysisCount={emptyAnalysisCount}
      />
    </div>
  );
}
