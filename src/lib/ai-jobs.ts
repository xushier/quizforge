import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { AIConfig } from "./settings";
import {
  UNSUPPORTED_ANALYSIS_KEYWORDS,
  extractQuestionsWithAI,
  generateAnalysisWithAI,
  generateQuestionsWithAI,
  isContextRelevant,
  selectRelevantChunks,
  type AIExtractInput,
} from "./ai";
import { parseOptions, validateQuestionInput } from "./question";
import { questionFingerprint } from "./fingerprint";

const globalJobs = globalThis as unknown as { qfAiJobs?: Set<string> };
const runningJobs = globalJobs.qfAiJobs ?? new Set<string>();
globalJobs.qfAiJobs = runningJobs;

export function analysisScopeWhere(bankId: string, scope: "missing" | "all"): Prisma.QuestionWhereInput {
  if (scope === "all") return { bankId, status: "active" };
  return {
    bankId,
    status: "active",
    OR: [
      { analysis: "" },
      ...UNSUPPORTED_ANALYSIS_KEYWORDS.map((keyword) => ({ analysis: { contains: keyword } })),
    ],
  };
}

function errorMessage(error: unknown) {
  return (error instanceof Error ? error.message : "未知错误").slice(0, 500);
}

async function runJob(jobId: string, task: () => Promise<void>) {
  if (runningJobs.has(jobId)) return;
  runningJobs.add(jobId);
  try {
    await prisma.aiJob.update({ where: { id: jobId }, data: { status: "running" } });
    await task();
  } catch (error) {
    await prisma.aiJob
      .update({
        where: { id: jobId },
        data: { status: "failed", message: errorMessage(error) },
      })
      .catch(() => undefined);
  } finally {
    runningJobs.delete(jobId);
  }
}

/** 后台执行题目提取，完成后把草稿写入任务 result。 */
export function startExtractJob(jobId: string, config: AIConfig, input: AIExtractInput, total: number) {
  void runJob(jobId, async () => {
    const { drafts, warnings } = await extractQuestionsWithAI(config, input, {
      onProgress: async (done, chunkTotal) => {
        await prisma.aiJob.update({
          where: { id: jobId },
          data: { processed: done, total: chunkTotal },
        });
      },
    });
    if (drafts.length === 0) {
      throw new Error(warnings[0] || "AI 未识别到题目");
    }
    await prisma.aiJob.update({
      where: { id: jobId },
      data: {
        status: "succeeded",
        processed: total,
        total,
        succeeded: drafts.length,
        skipped: 0,
        failed: 0,
        result: JSON.stringify({ drafts, warnings }),
        message: warnings.slice(0, 3).join("；"),
      },
    });
  });
}

/** 后台批量生成解析，逐批更新进度。 */export function startAnalysisJob(
  jobId: string,
  bankId: string,
  scope: "missing" | "all",
  config: AIConfig
) {
  void runJob(jobId, async () => {
    const chunks = await prisma.knowledgeChunk.findMany({
      where: { document: { bankId } },
      select: {
        content: true,
        position: true,
        documentId: true,
        document: { select: { name: true } },
      },
      take: 8000,
    });
    if (chunks.length === 0) throw new Error("该题库还没有知识文档，请先上传");
    const knowledge = chunks.map((chunk) => ({
      content: chunk.content,
      documentId: chunk.documentId,
      documentName: chunk.document.name,
      position: chunk.position,
    }));

    const where = analysisScopeWhere(bankId, scope);
    const attempted = new Set<string>();
    let processed = 0;
    let succeeded = 0;
    let skipped = 0;
    let failed = 0;
    let consecutiveFailures = 0;
    let lastError = "";

    while (true) {
      if (consecutiveFailures >= 5) {
        lastError = `AI 连续调用失败，已停止：${lastError}`;
        break;
      }
      const batch = await prisma.question.findMany({
        where: { ...where, id: { notIn: [...attempted] } },
        take: 30,
        orderBy: { createdAt: "asc" },
      });
      if (batch.length === 0) break;

      let cursor = 0;
      async function worker() {
        while (true) {
          const index = cursor++;
          if (index >= batch.length) return;
          const question = batch[index];
          attempted.add(question.id);
          try {
            const options = parseOptions(question.options);
            const questionText = `${question.content}\n${options
              .map((option) => `${option.key}. ${option.text}`)
              .join("\n")}`;
            const relevant = selectRelevantChunks(questionText, knowledge, 3, 6000);
            if (!isContextRelevant(relevant)) {
              skipped++;
              continue;
            }
            const result = await generateAnalysisWithAI(
              config,
              { type: question.type, content: question.content, options },
              relevant.context,
              relevant.sources
            );
            if (!result.analysis) {
              skipped++;
              continue;
            }
            await prisma.question.update({
              where: { id: question.id },
              data: {
                analysis: result.analysis.slice(0, 4000),
                analysisSources: JSON.stringify(result.sources).slice(0, 4000),
              },
            });
            succeeded++;
            consecutiveFailures = 0;
          } catch (error) {
            failed++;
            consecutiveFailures++;
            lastError = errorMessage(error);
          } finally {
            processed++;
          }
        }
      }

      await Promise.all(Array.from({ length: Math.min(3, batch.length) }, () => worker()));
      await prisma.aiJob.update({
        where: { id: jobId },
        data: { processed, succeeded, skipped, failed },
      });
    }

    if (processed === 0) {
      throw new Error(lastError || "没有需要处理的题目");
    }

    const message = lastError
      ? `${lastError}（成功 ${succeeded}，跳过 ${skipped}，失败 ${failed}）`
      : `成功 ${succeeded}，跳过 ${skipped}，失败 ${failed}`;
    await prisma.aiJob.update({
      where: { id: jobId },
      data: {
        status: "succeeded",
        processed,
        succeeded,
        skipped,
        failed,
        message,
      },
    });
  });
}

function sampleKnowledgeContext(
  chunks: Array<{ content: string }>,
  maxLength = 12000
): string {
  const step = Math.max(1, Math.ceil(chunks.length / 12));
  let context = "";
  for (let index = 0; index < chunks.length && context.length < maxLength; index += step) {
    context += `[资料 ${index + 1}] ${chunks[index].content}\n\n`;
  }
  return context.slice(0, maxLength);
}

/** 后台基于知识库生成题目，校验、去重后直接写入题库。 */
export function startGenerateJob(
  jobId: string,
  bankId: string,
  config: AIConfig,
  options: { count: number; types: string[]; difficulty: number; topic: string }
) {
  void runJob(jobId, async () => {
    const chunks = await prisma.knowledgeChunk.findMany({
      where: { document: { bankId } },
      select: { content: true, position: true, documentId: true, document: { select: { name: true } } },
      take: 8000,
    });
    if (chunks.length === 0) throw new Error("该题库还没有知识文档，请先上传知识库资料");

    const knowledge = chunks.map((chunk) => ({
      content: chunk.content,
      documentId: chunk.documentId,
      documentName: chunk.document.name,
      position: chunk.position,
    }));
    const topic = options.topic.trim();
    let context = "";
    if (topic) {
      context = selectRelevantChunks(topic, knowledge, 12, 12000).context;
    }
    if (!context.trim()) {
      context = sampleKnowledgeContext(chunks);
    }

    const existing = await prisma.question.findMany({
      where: { bankId },
      select: { fingerprint: true },
    });
    const fingerprints = new Set(existing.map((item) => item.fingerprint).filter(Boolean));

    const count = Math.max(1, Math.min(50, options.count));
    let processed = 0;
    let succeeded = 0;
    let skipped = 0;
    let failed = 0;
    let consecutiveFailures = 0;
    let lastError = "";
    let iterations = 0;

    while (processed < count && iterations < 20) {
      iterations++;
      if (consecutiveFailures >= 2) break;
      const batchSize = Math.min(5, count - processed);
      try {
        const { drafts } = await generateQuestionsWithAI(config, context, {
          count: batchSize,
          types: options.types,
          difficulty: options.difficulty,
          topic,
        });
        if (drafts.length === 0) {
          failed += batchSize;
          processed += batchSize;
          consecutiveFailures++;
          lastError = "AI 未返回有效题目";
          continue;
        }
        consecutiveFailures = 0;
        for (const draft of drafts) {
          const validated = validateQuestionInput(draft.type, draft.content, draft.options, draft.answer);
          if (validated.error) {
            skipped++;
            processed++;
            continue;
          }
          const fingerprint = questionFingerprint(
            validated.type!,
            validated.content!,
            validated.options!
          );
          if (fingerprints.has(fingerprint)) {
            skipped++;
            processed++;
            continue;
          }
          await prisma.question.create({
            data: {
              bankId,
              type: validated.type!,
              content: validated.content!.slice(0, 4000),
              options: JSON.stringify(validated.options),
              answer: validated.answer!,
              analysis: draft.analysis.slice(0, 4000),
              difficulty: Math.max(1, Math.min(3, options.difficulty || draft.difficulty || 1)),
              tags: JSON.stringify(
                [...new Set([...(draft.tags || []), "AI生成"])].slice(0, 10)
              ),
              fingerprint,
            },
          });
          fingerprints.add(fingerprint);
          succeeded++;
          processed++;
        }
      } catch (error) {
        failed += batchSize;
        processed += batchSize;
        consecutiveFailures++;
        lastError = errorMessage(error);
      }
      await prisma.aiJob.update({
        where: { id: jobId },
        data: { processed, succeeded, skipped, failed },
      });
    }

    const message = `生成 ${succeeded} 道，跳过 ${skipped} 道（重复或格式无效），失败 ${failed} 道${
      lastError ? `；${lastError}` : ""
    }`;
    if (succeeded === 0) throw new Error(message);
    await prisma.aiJob.update({
      where: { id: jobId },
      data: {
        status: "succeeded",
        processed: count,
        total: count,
        succeeded,
        skipped,
        failed,
        message,
      },
    });
  });
}
