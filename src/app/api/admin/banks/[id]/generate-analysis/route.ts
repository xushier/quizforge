import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { getAIConfig } from "@/lib/settings";
import { generateAnalysisWithAI, selectRelevantChunks } from "@/lib/ai";
import { parseOptions } from "@/lib/question";

export const maxDuration = 300;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");
  const aiConfig = config;

  const body = await readJson<{ limit?: number }>(request);
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(body.limit) || 40)));

  const chunks = await prisma.knowledgeChunk.findMany({
    where: { document: { bankId: id } },
    select: { content: true },
    take: 8000,
  });
  if (chunks.length === 0) return fail("该题库还没有知识文档，请先上传");

  const questions = await prisma.question.findMany({
    where: { bankId: id, status: "active", analysis: "" },
    take: limit,
    orderBy: { createdAt: "asc" },
  });

  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  let cursor = 0;
  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= questions.length) return;
      const question = questions[index];
      try {
        const options = parseOptions(question.options);
        const questionText = `${question.content}\n${options.map((option) => `${option.key}. ${option.text}`).join("\n")}`;
        const context = selectRelevantChunks(questionText, chunks, 3, 6000);
        const analysis = await generateAnalysisWithAI(
          aiConfig,
          { type: question.type, content: question.content, options },
          context
        );
        if (analysis.trim()) {
          await prisma.question.update({
            where: { id: question.id },
            data: { analysis: analysis.trim().slice(0, 4000) },
          });
          updated++;
        } else {
          skipped++;
        }
      } catch (error) {
        skipped++;
        errors.push(error instanceof Error ? error.message : "未知错误");
      }
    }
  }

  // 并发处理，避免逐题串行等待
  await Promise.all(Array.from({ length: Math.min(3, questions.length) }, () => worker()));

  const remaining = await prisma.question.count({
    where: { bankId: id, status: "active", analysis: "" },
  });

  return ok({
    processed: questions.length,
    updated,
    skipped,
    remaining,
    errors: errors.slice(0, 5),
  });
}
