import { prisma } from "@/lib/db";
import { fail, ok, requireApiUser } from "@/lib/api";
import { canAccessBank } from "@/lib/access";
import { getAIConfig } from "@/lib/settings";
import { generateAnalysisWithAI, isContextRelevant, selectRelevantChunks } from "@/lib/ai";
import { parseOptions } from "@/lib/question";

export const maxDuration = 60;

/** 按需生成单题解析：已有解析直接返回，没有则检索知识库并调用 AI，成功后缓存到题目。 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const question = await prisma.question.findUnique({ where: { id } });
  if (!question) return fail("题目不存在", 404);
  if (!(await canAccessBank(auth.user, question.bankId))) return fail("无权访问该题目", 403);
  if (question.analysis.trim()) return ok({ analysis: question.analysis, cached: true });

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");

  const chunks = await prisma.knowledgeChunk.findMany({
    where: { document: { bankId: question.bankId } },
    select: { content: true },
    take: 8000,
  });
  if (chunks.length === 0) return fail("该题库还没有知识文档，无法生成解析");

  const options = parseOptions(question.options);
  const questionText = `${question.content}\n${options.map((option) => `${option.key}. ${option.text}`).join("\n")}`;
  const relevant = selectRelevantChunks(questionText, chunks, 3, 6000);
  if (!isContextRelevant(relevant)) {
    return ok({ analysis: "", cached: false, reason: "insufficient" });
  }

  const analysis = (
    await generateAnalysisWithAI(
      config,
      { type: question.type, content: question.content, options },
      relevant.context
    )
  ).trim();
  if (!analysis) {
    return ok({ analysis: "", cached: false, reason: "insufficient" });
  }

  await prisma.question.update({
    where: { id },
    data: { analysis: analysis.slice(0, 4000) },
  });
  return ok({ analysis, cached: false });
}
