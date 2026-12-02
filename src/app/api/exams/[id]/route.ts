import { prisma } from "@/lib/db";
import { fail, ok, requireApiUser } from "@/lib/api";
import { isExamOpen } from "@/lib/access";
import { safeJson } from "@/lib/utils";
import type { ExamConfig } from "@/lib/types";
import { parseOptions } from "@/lib/question";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      banks: { include: { bank: { select: { id: true, name: true } } } },
      participants: { where: { userId: auth.user.id } },
    },
  });
  if (!exam) return fail("考试不存在", 404);
  const participant = exam.participants[0];
  if (!participant) return fail("你不在本次考试的参与名单中", 403);

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });
  const now = Date.now();
  const open = exam.status !== "closed" && isExamOpen(exam.startAt, exam.endAt, 0, new Date(now));
  const canStart = open && (!exam.endAt || exam.endAt.getTime() >= now);

  let questions: Array<{
    id: string;
    type: string;
    content: string;
    options: Array<{ key: string; text: string }>;
    score: number;
    bankName: string;
    analysis?: string;
    answer?: unknown;
  }> = [];
  let endTime: number | null = null;

  if (participant.status !== "pending") {
    const examQuestions = await prisma.examQuestion.findMany({
      where: { examId: id },
      include: { question: { include: { bank: { select: { name: true } } } } },
      orderBy: { order: "asc" },
    });
    questions = examQuestions.map((item) => ({
      id: item.questionId,
      type: item.question.type,
      content: item.question.content,
      options: parseOptions(item.question.options),
      score: item.score,
      bankName: item.question.bank.name,
      ...(participant.status === "submitted"
        ? { analysis: item.question.analysis, answer: item.question.answer }
        : {}),
    }));
    if (participant.startedAt && participant.status !== "submitted") {
      endTime = participant.startedAt.getTime() + Math.max(1, config.duration) * 60 * 1000;
    }
  }

  return ok({
    exam: {
      id: exam.id,
      title: exam.title,
      description: exam.description,
      totalScore: exam.totalScore,
      startAt: exam.startAt,
      endAt: exam.endAt,
      status: exam.status,
      config,
      banks: exam.banks.map((item) => item.bank),
    },
    participant: {
      status: participant.status,
      answers: safeJson<Record<string, unknown>>(participant.answers, {}),
      totalScore: participant.totalScore,
      startedAt: participant.startedAt,
      submittedAt: participant.submittedAt,
      endTime,
    },
    canStart,
    open,
    serverTime: now,
    questions,
  });
}
