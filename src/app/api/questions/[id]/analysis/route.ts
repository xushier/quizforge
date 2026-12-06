import { prisma } from "@/lib/db";
import { fail, ok, requireApiUser } from "@/lib/api";
import { canAccessBank } from "@/lib/access";
import { getAIConfig } from "@/lib/settings";
import {
  generateAnalysisWithAI,
  isContextRelevant,
  isUnsupportedAnalysis,
  selectRelevantChunks,
} from "@/lib/ai";
import { parseOptions } from "@/lib/question";
import type { AnalysisSource } from "@/lib/types";

export const maxDuration = 60;

function parseSources(value: string): AnalysisSource[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as AnalysisSource[]) : [];
  } catch {
    return [];
  }
}

/** 按需生成单题解析：已有解析直接返回，没有则检索知识库并调用 AI，成功后缓存到题目。 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const question = await prisma.question.findUnique({ where: { id } });
  if (!question) return fail("题目不存在", 404);
  if (!(await canAccessBank(auth.user, question.bankId))) return fail("无权访问该题目", 403);
  if (question.analysis.trim() && !isUnsupportedAnalysis(question.analysis)) {
    return ok({
      analysis: question.analysis,
      sources: parseSources(question.analysisSources),
      cached: true,
    });
  }

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");

  const chunks = await prisma.knowledgeChunk.findMany({
    where: { document: { bankId: question.bankId } },
    select: {
      content: true,
      position: true,
      documentId: true,
      document: { select: { name: true } },
    },
    take: 8000,
  });
  if (chunks.length === 0) return fail("该题库还没有知识文档，无法生成解析");

  const options = parseOptions(question.options);
  const questionText = `${question.content}\n${options.map((option) => `${option.key}. ${option.text}`).join("\n")}`;
  const relevant = selectRelevantChunks(
    questionText,
    chunks.map((chunk) => ({
      content: chunk.content,
      documentId: chunk.documentId,
      documentName: chunk.document.name,
      position: chunk.position,
    })),
    3,
    6000
  );
  if (!isContextRelevant(relevant)) {
    return ok({ analysis: "", sources: [], cached: false, reason: "insufficient" });
  }

  const result = await generateAnalysisWithAI(
    config,
    { type: question.type, content: question.content, options },
    relevant.context,
    relevant.sources
  );
  if (!result.analysis) {
    return ok({ analysis: "", sources: [], cached: false, reason: "insufficient" });
  }

  await prisma.question.update({
    where: { id },
    data: {
      analysis: result.analysis.slice(0, 4000),
      analysisSources: JSON.stringify(result.sources).slice(0, 4000),
    },
  });
  return ok({ analysis: result.analysis, sources: result.sources, cached: false });
}
