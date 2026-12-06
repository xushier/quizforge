import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { gradeQuestionSet, loadQaConfig, recordWrongQuestions } from "@/lib/exam";
import { parseOptions } from "@/lib/question";
import { safeJson } from "@/lib/utils";
import type { PracticeConfig } from "@/lib/types";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;
  const attempt = await prisma.practiceAttempt.findFirst({ where: { id, userId: auth.user.id } });
  if (!attempt) return fail("练习记录不存在", 404);
  if (attempt.status === "submitted") return fail("本次练习已提交");

  const body = await readJson<{ answers?: Record<string, unknown> }>(request);
  const answers = {
    ...safeJson<Record<string, unknown>>(attempt.answers, {}),
    ...(body.answers && typeof body.answers === "object" ? body.answers : {}),
  };

  const config = safeJson<PracticeConfig>(attempt.config, {
    mode: attempt.mode as PracticeConfig["mode"],
    bankIds: [],
    shuffleQuestions: false,
    limit: 0,
    shuffleOptions: false,
  });

  if (attempt.mode === "mock") {
    const duration = Math.max(1, Number(config.duration) || 60) * 60 * 1000;
    const expired = Date.now() >= attempt.startedAt.getTime() + duration;
    if (config.allowEarlySubmit === false && !expired) {
      return fail("本场模拟考试不允许提前交卷");
    }
  }

  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  const questions = await prisma.question.findMany({ where: { id: { in: questionIds } } });
  const questionMap = new Map(questions.map((question) => [question.id, question]));

  const scoreByType = new Map<string, number>();
  for (const section of config.sections || []) {
    scoreByType.set(section.type, Number(section.score) || 0);
  }

  const items = questionIds
    .map((qid) => questionMap.get(qid))
    .filter((item): item is NonNullable<typeof item> => !!item)
    .map((question) => ({
      question,
      score: attempt.mode === "mock" ? scoreByType.get(question.type) || 1 : 1,
    }));

  const qaConfig = await loadQaConfig();
  const graded = gradeQuestionSet(items, answers, qaConfig);

  await prisma.practiceAttempt.update({
    where: { id },
    data: {
      answers: JSON.stringify(answers),
      score: graded.totalScore,
      totalScore: graded.maxScore,
      status: "submitted",
      finishedAt: new Date(),
    },
  });

  if (attempt.mode !== "recite") {
    await recordWrongQuestions(
      auth.user.id,
      graded.details.map((detail) => ({
        questionId: detail.questionId,
        type: detail.type,
        correct: detail.correct,
        userAnswer: detail.userAnswer,
      })),
      attempt.mode === "mock" ? "mock" : "practice"
    );
  }

  // 每日一练完成后记录打卡
  if (config.source === "daily" && config.dailyDate) {
    await prisma.dailyCheckin.upsert({
      where: { userId_date: { userId: auth.user.id, date: config.dailyDate } },
      update: {
        attemptId: attempt.id,
        questionCount: questionIds.length,
        answeredCount: graded.answeredCount,
        correctCount: graded.correctCount,
      },
      create: {
        userId: auth.user.id,
        date: config.dailyDate,
        attemptId: attempt.id,
        questionCount: questionIds.length,
        answeredCount: graded.answeredCount,
        correctCount: graded.correctCount,
      },
    });
  }

  return ok({
    ok: true,
    score: graded.totalScore,
    totalScore: graded.maxScore,
    correctCount: graded.correctCount,
    questionCount: questionIds.length,
    answeredCount: graded.answeredCount,
  });
}
