import { prisma } from "@/lib/db";
import { fail, ok, requireApiUser } from "@/lib/api";
import { safeJson } from "@/lib/utils";
import type { ExamConfig } from "@/lib/types";
import { makeOptionOrderWithSeed, parseOptions } from "@/lib/question";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) return fail("考试不存在", 404);
  if (exam.status === "closed") return fail("本次考试已关闭");
  if (exam.startAt.getTime() > Date.now()) return fail("考试尚未开始");
  if (exam.endAt && exam.endAt.getTime() < Date.now()) return fail("已超过最晚入场时间");

  const participant = await prisma.examParticipant.findUnique({
    where: { examId_userId: { examId: id, userId: auth.user.id } },
  });
  if (!participant) return fail("你不在本次考试的参与名单中", 403);
  if (participant.status === "submitted") return fail("你已交卷，不能重复参加");

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });

  let startedAt = participant.startedAt;
  if (participant.status === "pending" || !startedAt) {
    startedAt = new Date();
    await prisma.examParticipant.update({
      where: { id: participant.id },
      data: { status: "in_progress", startedAt },
    });
  }

  const examQuestions = await prisma.examQuestion.findMany({
    where: { examId: id },
    include: { question: { include: { bank: { select: { name: true } } } } },
    orderBy: { order: "asc" },
  });

  const endTime = startedAt.getTime() + Math.max(1, config.duration) * 60 * 1000;

  return ok({
    startedAt,
    endTime,
    serverTime: Date.now(),
    answers: safeJson<Record<string, unknown>>(participant.answers, {}),
    config,
    totalScore: exam.totalScore,
    questions: examQuestions.map((item) => ({
      id: item.questionId,
      type: item.question.type,
      content: item.question.content,
      options: parseOptions(item.question.options),
      optionOrder: makeOptionOrderWithSeed(
        item.question,
        config.shuffleOptions,
        `${participant.id}:${item.question.id}`
      ),
      score: item.score,
      bankName: item.question.bank.name,
    })),
  });
}
