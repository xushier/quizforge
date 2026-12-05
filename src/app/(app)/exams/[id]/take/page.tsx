import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { safeJson } from "@/lib/utils";
import { makeOptionOrderWithSeed, parseOptions, toQuestionDTO } from "@/lib/question";
import type { ExamConfig } from "@/lib/types";
import { ExamRunner } from "@/components/exam-runner";

export const dynamic = "force-dynamic";

export default async function ExamTakePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) notFound();
  const participant = await prisma.examParticipant.findUnique({
    where: { examId_userId: { examId: id, userId: user.id } },
  });
  if (!participant) redirect(`/exams/${id}`);
  if (participant.status === "submitted") redirect(`/exams/${id}/result`);
  if (participant.status !== "in_progress" || !participant.startedAt) redirect(`/exams/${id}`);

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });

  const examQuestions = await prisma.examQuestion.findMany({
    where: { examId: id },
    include: { question: { include: { bank: { select: { name: true } } } } },
    orderBy: { order: "asc" },
  });

  const questions = examQuestions.map((item) =>
    toQuestionDTO(item.question, {
      reveal: false,
      score: item.score,
      bankName: item.question.bank.name,
      optionOrder: makeOptionOrderWithSeed(
        item.question,
        config.shuffleOptions,
        `${participant.id}:${item.question.id}`
      ),
    })
  );

  const endTime = participant.startedAt.getTime() + Math.max(1, config.duration) * 60 * 1000;

  return (
    <ExamRunner
      examId={exam.id}
      examTitle={exam.title}
      questions={questions}
      initialAnswers={safeJson<Record<string, unknown>>(participant.answers, {})}
      endTime={endTime}
      allowEarlySubmit={config.allowEarlySubmit}
      antiCheat={config.antiCheat !== false}
    />
  );
}
