import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { safeJson } from "@/lib/utils";
import { parseOptions, toQuestionDTO } from "@/lib/question";
import { getSettings } from "@/lib/settings";
import type { PracticeConfig } from "@/lib/types";
import { PracticeRunner } from "@/components/practice-runner";
import { MockRunner } from "@/components/mock-runner";

export const dynamic = "force-dynamic";

export default async function PracticeSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  const attempt = await prisma.practiceAttempt.findFirst({ where: { id, userId: user.id } });
  if (!attempt) notFound();
  if (attempt.status === "submitted") redirect(`/practice/result/${attempt.id}`);

  const config = safeJson<PracticeConfig>(attempt.config, {
    mode: attempt.mode as PracticeConfig["mode"],
    bankIds: [],
    shuffleQuestions: false,
    limit: 0,
    shuffleOptions: false,
  });
  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  if (questionIds.length === 0) {
    return <p className="text-sm text-muted-foreground">本次练习没有题目。</p>;
  }

  const [questions, banks, favorites, wrongRecords, settings] = await Promise.all([
    prisma.question.findMany({ where: { id: { in: questionIds } } }),
    prisma.questionBank.findMany({
      where: { id: { in: config.bankIds || [] } },
      select: { id: true, name: true },
    }),
    prisma.favorite.findMany({
      where: { userId: user.id, questionId: { in: questionIds } },
      select: { questionId: true },
    }),
    prisma.wrongQuestion.findMany({
      where: { userId: user.id, questionId: { in: questionIds } },
      select: { questionId: true, wrongCount: true },
    }),
    getSettings(),
  ]);

  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const favoriteSet = new Set(favorites.map((item) => item.questionId));
  const wrongMap = new Map(wrongRecords.map((item) => [item.questionId, item.wrongCount]));
  const scoreByType = new Map<string, number>(
    (config.sections || []).map((section) => [section.type as string, section.score])
  );
  const bankName = banks.map((bank) => bank.name).join("、") || "题库练习";

  const dtoList = questionIds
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

  if (attempt.mode === "mock") {
    const duration = Math.max(1, Number(config.duration) || 60);
    const endTime = attempt.startedAt.getTime() + duration * 60 * 1000;
    return (
      <MockRunner
        attemptId={attempt.id}
        questions={dtoList}
        initialAnswers={safeJson<Record<string, unknown>>(attempt.answers, {})}
        endTime={endTime}
        allowEarlySubmit={config.allowEarlySubmit !== false}
        antiCheat={config.antiCheat === true}
      />
    );
  }

  return (
    <PracticeRunner
      attemptId={attempt.id}
      mode={attempt.mode === "recite" ? "recite" : "practice"}
      bankName={bankName}
      questions={dtoList}
      initialAnswers={safeJson<Record<string, unknown>>(attempt.answers, {})}
      aiAnalysisEnabled={settings["practice.aiAnalysis"] === "true"}
    />
  );
}

export const runtime = "nodejs";
export const preferredRegion = "auto";
