import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageStaff } from "@/lib/page";
import { canManageBank } from "@/lib/access";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { AIExtractForm } from "./ai-extract-form";
import { GenerateQuestionsForm } from "./generate-form";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function AIExtractPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageStaff();
  const { id } = await params;
  const [bank, settings] = await Promise.all([
    prisma.questionBank.findUnique({ where: { id } }),
    getSettings(),
  ]);
  if (!bank || !(await canManageBank(user, id))) notFound();
  const aiReady = Boolean(settings["ai.apiKey"]);

  return (
    <div>
      <PageHeader
        title={`AI 提取题目 · ${bank.name}`}
        description="上传题库文件，调用已配置的 AI 自动识别题目、选项、答案与解析"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href={`/admin/banks/${bank.id}`}>
                <ArrowLeft /> 返回题库
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/settings">AI 配置</Link>
            </Button>
          </div>
        }
      />
      {!aiReady && (
        <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-400">
          尚未配置 AI API Key，请先前往「系统设置 → AI 配置」完成配置并测试连接。
        </div>
      )}
      <div className="space-y-6">
        <GenerateQuestionsForm bankId={bank.id} aiReady={aiReady} />
        <AIExtractForm bankId={bank.id} />
      </div>
    </div>
  );
}
