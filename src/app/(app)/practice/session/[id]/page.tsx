import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { safeJson } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { loadPracticeQuestionPage } from "@/lib/practice-questions";
import { PracticeRunner } from "@/components/practice-runner";
import { MockRunner } from "@/components/mock-runner";
import type { PracticeConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;

export default async function PracticeSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  const attempt = await prisma.practiceAttempt.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      userId: true,
      mode: true,
      questionIds: true,
      config: true,
      status: true,
      answers: true,
      startedAt: true,
    },
  });
  if (!attempt) notFound();
  if (attempt.status === "submitted") redirect(`/practice/result/${attempt.id}`);

  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  if (questionIds.length === 0) {
    return <p className="text-sm text-muted-foreground">本次练习没有题目。</p>;
  }

  const settings = await getSettings();
  const isMock = attempt.mode === "mock";
  const config = safeJson<PracticeConfig>(attempt.config, {
    mode: attempt.mode as PracticeConfig["mode"],
    bankIds: [],
    shuffleQuestions: false,
    limit: 0,
    shuffleOptions: false,
  });
  const page = await loadPracticeQuestionPage(attempt, 0, isMock ? questionIds.length : PAGE_SIZE);

  if (isMock) {
    const duration = Math.max(1, Number(config.duration) || 60);
    const endTime = attempt.startedAt.getTime() + duration * 60 * 1000;
    return (
      <MockRunner
        attemptId={attempt.id}
        questions={page.questions}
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
      bankName={page.bankName}
      questions={page.questions}
      totalQuestions={page.total}
      pageSize={PAGE_SIZE}
      initialAnswers={safeJson<Record<string, unknown>>(attempt.answers, {})}
      aiAnalysisEnabled={settings["practice.aiAnalysis"] === "true"}
      instantFeedback={config.instantFeedback === true}
    />
  );
}

export const runtime = "nodejs";
export const preferredRegion = "auto";
