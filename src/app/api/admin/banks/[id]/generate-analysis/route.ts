import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { getAIConfig } from "@/lib/settings";
import {
  UNSUPPORTED_ANALYSIS_KEYWORDS,
  generateAnalysisWithAI,
  isContextRelevant,
  selectRelevantChunks,
} from "@/lib/ai";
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

  const body = await readJson<{ limit?: number; excludeIds?: string[]; scope?: "missing" | "all" }>(request);
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(body.limit) || 40)));
  // 全量重新解析会覆盖已有解析；默认只补全缺失或可疑解析
  const scope = body.scope === "all" ? "all" : "missing";
  // 本次点击中已经尝试过的题目，避免下一批反复重试导致统计翻倍
  const excludeIds = Array.isArray(body.excludeIds)
    ? [...new Set(body.excludeIds.filter((item): item is string => typeof item === "string"))].slice(0, 10000)
    : [];

  const chunks = await prisma.knowledgeChunk.findMany({
    where: { document: { bankId: id } },
    select: { content: true },
    take: 8000,
  });
  if (chunks.length === 0) return fail("该题库还没有知识文档，请先上传");

  const scopeWhere: Prisma.QuestionWhereInput =
    scope === "all"
      ? { bankId: id, status: "active" }
      : {
          bankId: id,
          status: "active",
          OR: [
            { analysis: "" },
            ...UNSUPPORTED_ANALYSIS_KEYWORDS.map((keyword) => ({ analysis: { contains: keyword } })),
          ],
        };

  const questions = await prisma.question.findMany({
    where: {
      ...scopeWhere,
      ...(excludeIds.length > 0 ? { id: { notIn: excludeIds } } : {}),
    },
    take: limit,
    orderBy: { createdAt: "asc" },
  });

  let updated = 0;
  let skipped = 0;
  const skippedIds: string[] = [];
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
        const relevant = selectRelevantChunks(questionText, chunks, 3, 6000);
        // 知识库中没有足够相关的内容，直接留空，不调用 AI 生成“找不到”的伪解析
        if (!isContextRelevant(relevant)) {
          skipped++;
          skippedIds.push(question.id);
          continue;
        }
        const analysis = await generateAnalysisWithAI(
          aiConfig,
          { type: question.type, content: question.content, options },
          relevant.context
        );
        if (analysis.trim()) {
          await prisma.question.update({
            where: { id: question.id },
            data: { analysis: analysis.trim().slice(0, 4000) },
          });
          updated++;
        } else {
          skipped++;
          skippedIds.push(question.id);
        }
      } catch (error) {
        skipped++;
        skippedIds.push(question.id);
        errors.push(error instanceof Error ? error.message : "未知错误");
      }
    }
  }

  // 并发处理，避免逐题串行等待
  await Promise.all(Array.from({ length: Math.min(3, questions.length) }, () => worker()));

  const processedIds = questions.map((question) => question.id);
  const attempted = [...excludeIds, ...processedIds];
  const [remaining, total] = await Promise.all([
    prisma.question.count({
      where: { ...scopeWhere, ...(attempted.length > 0 ? { id: { notIn: attempted } } : {}) },
    }),
    prisma.question.count({ where: scopeWhere }),
  ]);

  return ok({
    processed: questions.length,
    processedIds,
    updated,
    skipped,
    skippedIds,
    remaining,
    total,
    errors: errors.slice(0, 5),
  });
}
