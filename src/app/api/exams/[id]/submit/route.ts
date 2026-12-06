import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { gradeQuestionSet, loadQaConfig, recordWrongQuestions } from "@/lib/exam";
import {
  createInAppNotifications,
  dispatchEvent,
  getAdminIds,
  resolveNotificationText,
} from "@/lib/notify";
import { safeJson } from "@/lib/utils";
import type { ExamConfig } from "@/lib/types";
import { isQuestionAnswered } from "@/lib/question";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) return fail("考试不存在", 404);

  const participant = await prisma.examParticipant.findUnique({
    where: { examId_userId: { examId: id, userId: auth.user.id } },
  });
  if (!participant) return fail("你不在本次考试的参与名单中", 403);
  if (participant.status === "submitted") return fail("你已交卷");
  if (participant.status !== "in_progress") return fail("考试尚未开始");

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });
  const startedAt = participant.startedAt || new Date();
  const deadline = startedAt.getTime() + Math.max(1, config.duration) * 60 * 1000;
  const expired = Date.now() >= deadline;
  if (config.allowEarlySubmit === false && !expired) {
    return fail("本场考试不允许提前交卷");
  }

  const body = await readJson<{ answers?: Record<string, unknown> }>(request);
  const answers = {
    ...safeJson<Record<string, unknown>>(participant.answers, {}),
    ...(body.answers && typeof body.answers === "object" ? body.answers : {}),
  };

  const examQuestions = await prisma.examQuestion.findMany({
    where: { examId: id },
    include: { question: true },
    orderBy: { order: "asc" },
  });

  const qaConfig = await loadQaConfig();
  const graded = gradeQuestionSet(
    examQuestions.map((item) => ({ question: item.question, score: item.score })),
    answers,
    qaConfig
  );

  const unansweredCount = examQuestions.filter(
    (item) => !isQuestionAnswered(item.question.type, answers[item.questionId])
  ).length;

  await prisma.examParticipant.update({
    where: { id: participant.id },
    data: {
      status: "submitted",
      answers: JSON.stringify(answers),
      totalScore: graded.totalScore,
      sectionScores: JSON.stringify(graded.sectionScores),
      submittedAt: new Date(),
    },
  });

  await recordWrongQuestions(
    auth.user.id,
    graded.details.map((detail) => ({
      questionId: detail.questionId,
      type: detail.type,
      correct: detail.correct,
      userAnswer: detail.userAnswer,
    })),
    "exam"
  );

  const adminIds = await getAdminIds();
  const submitNotification = await resolveNotificationText(
    "exam_submitted",
    {
      title: "考试交卷：{examTitle}",
      content: "{userName} 已交卷，得分 {score}/{maxScore}。",
    },
    {
      examTitle: exam.title,
      userName: auth.user.displayName,
      score: graded.totalScore,
      maxScore: graded.maxScore,
    }
  );
  await createInAppNotifications(adminIds, {
    title: submitNotification.title,
    content: submitNotification.content,
    type: "exam",
    link: `/admin/exams/${exam.id}`,
  });
  void dispatchEvent("exam_submitted", submitNotification.title, submitNotification.content, {
    link: `/admin/exams/${exam.id}`,
  });

  const remaining = await prisma.examParticipant.count({
    where: { examId: id, status: { not: "submitted" } },
  });
  if (remaining === 0) {
    const finishNotification = await resolveNotificationText(
      "exam_finished",
      {
        title: "考试结束：{examTitle}",
        content: "考试「{examTitle}」所有考生均已交卷，可前往后台查看成绩统计。",
      },
      { examTitle: exam.title }
    );
    await createInAppNotifications(adminIds, {
      title: finishNotification.title,
      content: finishNotification.content,
      type: "exam",
      link: `/admin/exams/${exam.id}`,
    });
    void dispatchEvent("exam_finished", finishNotification.title, finishNotification.content, {
      link: `/admin/exams/${exam.id}`,
    });
  }

  return ok({
    ok: true,
    score: graded.totalScore,
    totalScore: graded.maxScore,
    correctCount: graded.correctCount,
    answeredCount: graded.answeredCount,
    questionCount: examQuestions.length,
    unansweredCount,
    allSubmitted: remaining === 0,
  });
}
