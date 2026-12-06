import { prisma } from "./db";
import { safeJson } from "./utils";
import { toQuestionDTO } from "./question";
import type { PracticeConfig, QuestionDTO } from "./types";

/** 按尝试记录中的题目顺序，分批加载练习题目（含收藏、错题、选项乱序信息）。 */
export async function loadPracticeQuestionPage(
  attempt: {
    id: string;
    userId: string;
    mode: string;
    questionIds: string;
    config: string;
  },
  offset = 0,
  limit = 40
): Promise<{ questions: QuestionDTO[]; total: number; bankName: string }> {
  const config = safeJson<PracticeConfig>(attempt.config, {
    mode: attempt.mode as PracticeConfig["mode"],
    bankIds: [],
    shuffleQuestions: false,
    limit: 0,
    shuffleOptions: false,
  });
  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  const total = questionIds.length;
  const start = Math.max(0, Math.trunc(offset) || 0);
  const size = Math.max(1, Math.min(100, Math.trunc(limit) || 40));
  const pageIds = questionIds.slice(start, start + size);
  if (pageIds.length === 0) {
    return { questions: [], total, bankName: "题库练习" };
  }

  const [questions, banks, favorites, wrongRecords] = await Promise.all([
    prisma.question.findMany({ where: { id: { in: pageIds } } }),
    prisma.questionBank.findMany({
      where: { id: { in: config.bankIds || [] } },
      select: { id: true, name: true },
    }),
    prisma.favorite.findMany({
      where: { userId: attempt.userId, questionId: { in: pageIds } },
      select: { questionId: true },
    }),
    prisma.wrongQuestion.findMany({
      where: { userId: attempt.userId, questionId: { in: pageIds } },
      select: { questionId: true, wrongCount: true },
    }),
  ]);

  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const favoriteSet = new Set(favorites.map((item) => item.questionId));
  const wrongMap = new Map(wrongRecords.map((item) => [item.questionId, item.wrongCount]));
  const scoreByType = new Map<string, number>(
    (config.sections || []).map((section) => [section.type as string, section.score])
  );

  const dtoList = pageIds
    .map((questionId) => questionMap.get(questionId))
    .filter((question): question is NonNullable<typeof question> => !!question)
    .map((question) =>
      toQuestionDTO(question, {
        reveal: attempt.mode === "recite",
        favorite: favoriteSet.has(question.id),
        wrongCount: wrongMap.get(question.id),
        optionOrder: config.optionOrders?.[question.id],
        bankName: banks.find((bank) => bank.id === question.bankId)?.name,
        score: attempt.mode === "mock" ? scoreByType.get(question.type) || 1 : undefined,
      })
    );

  return {
    questions: dtoList,
    total,
    bankName: banks.map((bank) => bank.name).join("、") || "题库练习",
  };
}
