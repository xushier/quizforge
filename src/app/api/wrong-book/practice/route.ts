import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { makeOptionOrder } from "@/lib/question";
import type { PracticeConfig } from "@/lib/types";

/** 从错题本按当前筛选结果组卷，创建一次普通练习。 */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ ids?: string[] }>(request);
  const ids = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === "string") : [];

  const records = await prisma.wrongQuestion.findMany({
    where: {
      userId: auth.user.id,
      ...(ids.length > 0 ? { id: { in: ids } } : { masteredAt: null }),
    },
    include: { question: true },
    orderBy: { lastWrongAt: "desc" },
    take: 200,
  });
  const usable = records.filter((item) => item.question.status === "active");
  if (usable.length === 0) return fail("没有可练习的错题");

  const optionOrders: Record<string, string[]> = {};
  for (const item of usable) {
    optionOrders[item.question.id] = makeOptionOrder(item.question, true);
  }

  const bankIds = [...new Set(usable.map((item) => item.question.bankId))];
  const config: PracticeConfig = {
    mode: "practice",
    bankIds,
    shuffleQuestions: false,
    limit: usable.length,
    shuffleOptions: true,
    optionOrders,
    source: "wrong",
  };

  const attempt = await prisma.practiceAttempt.create({
    data: {
      userId: auth.user.id,
      mode: "practice",
      bankId: bankIds.length === 1 ? bankIds[0] : null,
      config: JSON.stringify(config),
      questionIds: JSON.stringify(usable.map((item) => item.questionId)),
      totalScore: usable.length,
    },
  });

  return ok({ attemptId: attempt.id, count: usable.length });
}
