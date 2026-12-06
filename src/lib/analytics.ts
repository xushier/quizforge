import { prisma } from "./db";
import { gradeAnswer, isQuestionAnswered } from "./question";
import { loadQaConfig } from "./exam";
import { safeJson } from "./utils";
import { todayString } from "./daily";

export interface QuestionAccuracy {
  questionId: string;
  content: string;
  type: string;
  bankName: string;
  answered: number;
  correct: number;
  accuracy: number;
}

export interface UserTypeAccuracy {
  key: string;
  name: string;
  groupName: string;
  type: string;
  answered: number;
  correct: number;
  accuracy: number;
}

export interface TrendPoint {
  date: string;
  attempts: number;
  examSubmissions: number;
  avgRate: number;
}

export interface DiscriminationRow {
  questionId: string;
  content: string;
  type: string;
  topRate: number;
  bottomRate: number;
  discrimination: number;
  samples: number;
}

export interface AnalyticsOverview {
  questions: QuestionAccuracy[];
  users: UserTypeAccuracy[];
  groups: UserTypeAccuracy[];
  trend: TrendPoint[];
  discrimination: DiscriminationRow[];
  exams: Array<{ id: string; title: string }>;
  selectedExamId: string;
  totals: { practiceAttempts: number; examSubmissions: number; answered: number };
}

interface QuestionMeta {
  id: string;
  type: string;
  answer: string;
  options: string;
  content: string;
  bankName: string;
}

export async function getAnalyticsOverview(
  examId?: string,
  minAnswered = 3
): Promise<AnalyticsOverview> {
  const [qaConfig, attempts, participants, exams] = await Promise.all([
    loadQaConfig(),
    prisma.practiceAttempt.findMany({
      where: { status: "submitted", mode: { in: ["practice", "mock"] } },
      orderBy: { finishedAt: "desc" },
      take: 1500,
      include: { user: { select: { id: true, displayName: true, group: { select: { name: true } } } } },
    }),
    prisma.examParticipant.findMany({
      where: { status: "submitted" },
      orderBy: { submittedAt: "desc" },
      take: 1500,
      include: {
        user: { select: { id: true, displayName: true, group: { select: { name: true } } } },
        exam: {
          select: {
            id: true,
            title: true,
            totalScore: true,
            questions: { select: { questionId: true } },
          },
        },
      },
    }),
    prisma.exam.findMany({
      select: { id: true, title: true },
      orderBy: { startAt: "desc" },
      take: 50,
    }),
  ]);

  const questionIds = new Set<string>();
  for (const attempt of attempts) {
    for (const id of safeJson<string[]>(attempt.questionIds, [])) questionIds.add(id);
  }
  for (const participant of participants) {
    for (const item of participant.exam.questions) questionIds.add(item.questionId);
  }

  const questionRows =
    questionIds.size > 0
      ? await prisma.question.findMany({
          where: { id: { in: [...questionIds] } },
          select: {
            id: true,
            type: true,
            answer: true,
            options: true,
            content: true,
            bank: { select: { name: true } },
          },
        })
      : [];
  const metaMap = new Map<string, QuestionMeta>(
    questionRows.map((question) => [
      question.id,
      {
        id: question.id,
        type: question.type,
        answer: question.answer,
        options: question.options,
        content: question.content,
        bankName: question.bank.name,
      },
    ])
  );

  const questionStats = new Map<string, { answered: number; correct: number }>();
  const userStats = new Map<string, { name: string; groupName: string; type: string; answered: number; correct: number }>();
  const trendMap = new Map<string, { attempts: number; examSubmissions: number; rateSum: number; rateCount: number }>();
  let totalAnswered = 0;

  function record(
    question: QuestionMeta,
    userAnswer: unknown,
    user: { id: string; displayName: string; group?: { name: string } | null },
    date: string
  ) {
    if (!isQuestionAnswered(question.type, userAnswer)) return;
    const correct = gradeAnswer(question, userAnswer, qaConfig).correct;
    totalAnswered++;
    const qStat = questionStats.get(question.id) || { answered: 0, correct: 0 };
    qStat.answered++;
    if (correct) qStat.correct++;
    questionStats.set(question.id, qStat);

    const key = `${user.id}:${question.type}`;
    const uStat = userStats.get(key) || {
      name: user.displayName,
      groupName: user.group?.name || "未分组",
      type: question.type,
      answered: 0,
      correct: 0,
    };
    uStat.answered++;
    if (correct) uStat.correct++;
    userStats.set(key, uStat);
    return { date, correct };
  }

  function addTrend(date: string, rate: number, isExam: boolean) {
    const point = trendMap.get(date) || { attempts: 0, examSubmissions: 0, rateSum: 0, rateCount: 0 };
    if (isExam) point.examSubmissions++;
    else point.attempts++;
    if (Number.isFinite(rate)) {
      point.rateSum += Math.max(0, Math.min(100, rate));
      point.rateCount++;
    }
    trendMap.set(date, point);
  }

  for (const attempt of attempts) {
    const answers = safeJson<Record<string, unknown>>(attempt.answers, {});
    const date = todayString(attempt.finishedAt || attempt.startedAt);
    for (const questionId of safeJson<string[]>(attempt.questionIds, [])) {
      const meta = metaMap.get(questionId);
      if (!meta) continue;
      record(meta, answers[questionId], attempt.user, date);
    }
    const rate = attempt.totalScore > 0 ? (attempt.score / attempt.totalScore) * 100 : Number.NaN;
    addTrend(date, rate, false);
  }

  for (const participant of participants) {
    const answers = safeJson<Record<string, unknown>>(participant.answers, {});
    const date = todayString(participant.submittedAt || participant.startedAt || new Date());
    for (const item of participant.exam.questions) {
      const meta = metaMap.get(item.questionId);
      if (!meta) continue;
      record(meta, answers[item.questionId], participant.user, date);
    }
    const rate =
      participant.exam.totalScore > 0
        ? (participant.totalScore / participant.exam.totalScore) * 100
        : Number.NaN;
    addTrend(date, rate, true);
  }

  const questions: QuestionAccuracy[] = [...questionStats.entries()]
    .map(([questionId, stat]) => {
      const meta = metaMap.get(questionId);
      return {
        questionId,
        content: meta?.content || "（题目已删除）",
        type: meta?.type || "",
        bankName: meta?.bankName || "",
        answered: stat.answered,
        correct: stat.correct,
        accuracy: stat.answered > 0 ? Math.round((stat.correct / stat.answered) * 1000) / 10 : 0,
      };
    })
    .filter((item) => item.answered >= Math.max(1, minAnswered))
    .sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered);

  const userRows: UserTypeAccuracy[] = [...userStats.entries()].map(([key, stat]) => ({
    key,
    name: stat.name,
    groupName: stat.groupName,
    type: stat.type,
    answered: stat.answered,
    correct: stat.correct,
    accuracy: stat.answered > 0 ? Math.round((stat.correct / stat.answered) * 1000) / 10 : 0,
  }));

  const groupMap = new Map<string, { type: string; answered: number; correct: number }>();
  for (const stat of userStats.values()) {
    const key = `${stat.groupName}:${stat.type}`;
    const row = groupMap.get(key) || { type: stat.type, answered: 0, correct: 0 };
    row.answered += stat.answered;
    row.correct += stat.correct;
    groupMap.set(key, row);
  }
  const groups: UserTypeAccuracy[] = [...groupMap.entries()].map(([key, stat]) => ({
    key,
    name: key.split(":")[0],
    groupName: key.split(":")[0],
    type: stat.type,
    answered: stat.answered,
    correct: stat.correct,
    accuracy: stat.answered > 0 ? Math.round((stat.correct / stat.answered) * 1000) / 10 : 0,
  }));

  const trend: TrendPoint[] = [...trendMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-30)
    .map(([date, point]) => ({
      date,
      attempts: point.attempts,
      examSubmissions: point.examSubmissions,
      avgRate: point.rateCount > 0 ? Math.round((point.rateSum / point.rateCount) * 10) / 10 : 0,
    }));

  const selectedExamId = examId || exams.find((exam) => participants.some((p) => p.examId === exam.id))?.id || exams[0]?.id || "";
  const discrimination = buildDiscrimination(participants, selectedExamId, metaMap, qaConfig);

  return {
    questions,
    users: userRows.sort((a, b) => a.accuracy - b.accuracy),
    groups: groups.sort((a, b) => a.accuracy - b.accuracy),
    trend,
    discrimination,
    exams,
    selectedExamId,
    totals: {
      practiceAttempts: attempts.length,
      examSubmissions: participants.length,
      answered: totalAnswered,
    },
  };
}

function buildDiscrimination(
  participants: Array<{
    examId: string;
    totalScore: number;
    answers: string;
    exam: { questions: Array<{ questionId: string }> };
  }>,
  examId: string,
  metaMap: Map<string, QuestionMeta>,
  qaConfig: Awaited<ReturnType<typeof loadQaConfig>>
): DiscriminationRow[] {
  if (!examId) return [];
  const rows = participants
    .filter((participant) => participant.examId === examId)
    .sort((a, b) => b.totalScore - a.totalScore);
  if (rows.length < 2) return [];

  const groupSize = Math.max(1, Math.ceil(rows.length * 0.27));
  const top = rows.slice(0, groupSize);
  const bottom = rows.slice(-groupSize);
  const questionIds = [...new Set(rows.flatMap((row) => row.exam.questions.map((item) => item.questionId)))];

  const result: DiscriminationRow[] = [];
  for (const questionId of questionIds) {
    const meta = metaMap.get(questionId);
    if (!meta) continue;
    const rate = (group: typeof rows) => {
      let answered = 0;
      let correct = 0;
      for (const participant of group) {
        const answer = safeJson<Record<string, unknown>>(participant.answers, {})[questionId];
        if (!isQuestionAnswered(meta.type, answer)) continue;
        answered++;
        if (gradeAnswer(meta, answer, qaConfig).correct) correct++;
      }
      return answered > 0 ? (correct / answered) * 100 : Number.NaN;
    };
    const topRate = rate(top);
    const bottomRate = rate(bottom);
    if (!Number.isFinite(topRate) || !Number.isFinite(bottomRate)) continue;
    result.push({
      questionId,
      content: meta.content,
      type: meta.type,
      topRate: Math.round(topRate * 10) / 10,
      bottomRate: Math.round(bottomRate * 10) / 10,
      discrimination: Math.round((topRate - bottomRate) * 10) / 10,
      samples: rows.length,
    });
  }
  return result.sort((a, b) => a.discrimination - b.discrimination);
}
