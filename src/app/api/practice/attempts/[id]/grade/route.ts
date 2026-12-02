import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { loadQaConfig } from "@/lib/exam";
import { formatAnswerDisplay, gradeAnswer, parseOptions, parseStoredAnswer } from "@/lib/question";
import { safeJson } from "@/lib/utils";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;
  const attempt = await prisma.practiceAttempt.findFirst({ where: { id, userId: auth.user.id } });
  if (!attempt) return fail("练习记录不存在", 404);
  if (attempt.status === "submitted") return fail("练习已结束");
  if (attempt.mode !== "practice") return fail("当前模式不支持逐题判分", 403);

  const body = await readJson<{ questionId?: string; answer?: unknown }>(request);
  const questionId = body.questionId || "";
  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  if (!questionIds.includes(questionId)) return fail("题目不属于本次练习");

  const question = await prisma.question.findUnique({ where: { id: questionId } });
  if (!question) return fail("题目不存在", 404);

  const qaConfig = await loadQaConfig();
  const outcome = gradeAnswer(question, body.answer, qaConfig);
  const correctAnswer = parseStoredAnswer(question.type, question.answer);
  const options = parseOptions(question.options);

  const answers = safeJson<Record<string, unknown>>(attempt.answers, {});
  answers[questionId] = body.answer;
  await prisma.practiceAttempt.update({ where: { id }, data: { answers: JSON.stringify(answers) } });

  return ok({
    correct: outcome.correct,
    ratio: outcome.ratio,
    similarity: outcome.similarity,
    level: outcome.level,
    correctAnswer,
    correctAnswerText: formatAnswerDisplay(question.type, question.answer, options),
    analysis: question.analysis,
  });
}
