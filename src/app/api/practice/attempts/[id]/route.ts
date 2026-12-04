import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { toQuestionDTO } from "@/lib/question";
import { safeJson } from "@/lib/utils";
import type { PracticeConfig } from "@/lib/types";

async function getAttempt(userId: string, id: string) {
  return prisma.practiceAttempt.findFirst({ where: { id, userId } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;
  const attempt = await getAttempt(auth.user.id, id);
  if (!attempt) return fail("练习记录不存在", 404);

  const config = safeJson<PracticeConfig>(attempt.config, {
    mode: attempt.mode as PracticeConfig["mode"],
    bankIds: [],
    shuffleQuestions: false,
    limit: 0,
    shuffleOptions: false,
  });
  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  const questions = await prisma.question.findMany({ where: { id: { in: questionIds } } });
  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const ordered = questionIds.map((qid) => questionMap.get(qid)).filter((item): item is NonNullable<typeof item> => !!item);

  const [favorites, wrongRecords, banks] = await Promise.all([
    prisma.favorite.findMany({ where: { userId: auth.user.id, questionId: { in: questionIds } }, select: { questionId: true } }),
    prisma.wrongQuestion.findMany({ where: { userId: auth.user.id, questionId: { in: questionIds } }, select: { questionId: true, wrongCount: true } }),
    prisma.questionBank.findMany({ where: { id: { in: ordered.map((item) => item.bankId) } }, select: { id: true, name: true } }),
  ]);
  const favoriteSet = new Set(favorites.map((item) => item.questionId));
  const wrongMap = new Map(wrongRecords.map((item) => [item.questionId, item.wrongCount]));
  const bankMap = new Map(banks.map((item) => [item.id, item.name]));
  const reveal = attempt.mode === "recite";

  return ok({
    attempt: {
      id: attempt.id,
      mode: attempt.mode,
      status: attempt.status,
      config,
      answers: safeJson<Record<string, unknown>>(attempt.answers, {}),
      startedAt: attempt.startedAt,
      totalScore: attempt.totalScore,
      questions: ordered.map((question) =>
        toQuestionDTO(question, {
          reveal,
          favorite: favoriteSet.has(question.id),
          wrongCount: wrongMap.get(question.id) || 0,
          optionOrder: config.optionOrders?.[question.id],
          bankName: bankMap.get(question.bankId),
        })
      ),
    },
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;
  const attempt = await getAttempt(auth.user.id, id);
  if (!attempt) return fail("练习记录不存在", 404);
  if (attempt.status === "submitted") return fail("已完成的练习不能删除");

  await prisma.practiceAttempt.delete({ where: { id } });
  return ok({ ok: true });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;
  const attempt = await getAttempt(auth.user.id, id);
  if (!attempt) return fail("练习记录不存在", 404);
  if (attempt.status === "submitted") return fail("练习已结束");

  const body = await readJson<{ answers?: Record<string, unknown> }>(request);
  if (!body.answers || typeof body.answers !== "object") return fail("答案格式不正确");

  await prisma.practiceAttempt.update({
    where: { id },
    data: { answers: JSON.stringify(body.answers) },
  });
  return ok({ ok: true });
}
