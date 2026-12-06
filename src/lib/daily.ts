import { prisma } from "./db";
import type { SessionUser } from "./auth";
import { getVisibleBankIds } from "./access";
import { normalizeType, makeOptionOrder } from "./question";
import { shuffle } from "./utils";
import { type QuestionType } from "./constants";
import type { PracticeConfig } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface StudyPlanData {
  bankIds: string[];
  types: string[];
  count: number;
  enabled: boolean;
}

export interface DailyStatus {
  plan: StudyPlanData;
  today: { date: string; questionCount: number; answeredCount: number; correctCount: number } | null;
  streak: number;
  dueCount: number;
}

/** 以 Asia/Shanghai 时区计算日期字符串。 */
export function todayString(date = new Date()) {
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function shiftDate(date: string, days: number) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export async function getStudyPlan(userId: string): Promise<StudyPlanData> {
  const row = await prisma.studyPlan.findUnique({ where: { userId } });
  if (!row) return { bankIds: [], types: [], count: 10, enabled: true };
  return {
    bankIds: safeArray(row.bankIds),
    types: safeArray(row.types),
    count: Math.max(1, Math.min(100, row.count || 10)),
    enabled: row.enabled,
  };
}

function safeArray(raw: string): string[] {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** 连续打卡天数：今天已打卡则从今天起算，否则从昨天起算。 */
export async function getCheckinStreak(userId: string) {
  const rows = await prisma.dailyCheckin.findMany({
    where: { userId },
    orderBy: { date: "desc" },
    take: 400,
  });
  const dates = new Set(rows.map((row) => row.date));
  const today = todayString();
  let cursor = dates.has(today) ? today : shiftDate(today, -1);
  let streak = 0;
  while (dates.has(cursor)) {
    streak++;
    cursor = shiftDate(cursor, -1);
  }
  return { streak, today: rows.find((row) => row.date === today) || null, dates };
}

export async function getDueWrongCount(userId: string) {
  return prisma.wrongQuestion.count({
    where: {
      userId,
      masteredAt: null,
      question: { status: "active" },
      nextReviewAt: { lte: new Date() },
    },
  });
}

export async function getDailyStatus(user: SessionUser): Promise<DailyStatus> {
  const [plan, checkin, dueCount] = await Promise.all([
    getStudyPlan(user.id),
    getCheckinStreak(user.id),
    getDueWrongCount(user.id),
  ]);
  return {
    plan,
    today: checkin.today
      ? {
          date: checkin.today.date,
          questionCount: checkin.today.questionCount,
          answeredCount: checkin.today.answeredCount,
          correctCount: checkin.today.correctCount,
        }
      : null,
    streak: checkin.streak,
    dueCount,
  };
}

/** 每日一练组卷：优先到期错题，再按题库/题型随机补足。 */
export async function createDailyAttempt(user: SessionUser) {
  const plan = await getStudyPlan(user.id);
  const visible = await getVisibleBankIds(user);
  const planBanks = plan.bankIds.filter((bankId) => visible === "all" || visible.includes(bankId));
  const bankIds = planBanks.length > 0 ? planBanks : visible === "all" ? [] : visible;

  const typeFilter = plan.types
    .map((type) => normalizeType(type))
    .filter((type): type is QuestionType => type !== null);
  const count = Math.max(1, Math.min(100, plan.count || 10));
  const bankWhere = bankIds.length > 0 ? { bankId: { in: bankIds } } : {};
  const typeWhere = typeFilter.length > 0 ? { type: { in: typeFilter } } : {};

  const dueWrong = await prisma.wrongQuestion.findMany({
    where: {
      userId: user.id,
      masteredAt: null,
      nextReviewAt: { lte: new Date() },
      question: { status: "active", ...bankWhere, ...typeWhere },
    },
    include: { question: true },
    orderBy: { nextReviewAt: "asc" },
    take: count,
  });
  const picked = dueWrong.map((item) => item.question);
  const pickedIds = new Set(picked.map((question) => question.id));

  if (picked.length < count) {
    const pool = await prisma.question.findMany({
      where: {
        status: "active",
        ...bankWhere,
        ...typeWhere,
        ...(pickedIds.size > 0 ? { id: { notIn: [...pickedIds] } } : {}),
      },
      take: 1000,
    });
    picked.push(...shuffle(pool).slice(0, count - picked.length));
  }
  if (picked.length === 0) return null;

  const optionOrders: Record<string, string[]> = {};
  for (const question of picked) {
    optionOrders[question.id] = makeOptionOrder(question, true);
  }

  const usedBankIds = [...new Set(picked.map((question) => question.bankId))];
  const config: PracticeConfig = {
    mode: "practice",
    bankIds: usedBankIds,
    shuffleQuestions: false,
    limit: picked.length,
    shuffleOptions: true,
    optionOrders,
    source: "daily",
    dailyDate: todayString(),
  };

  const attempt = await prisma.practiceAttempt.create({
    data: {
      userId: user.id,
      mode: "practice",
      bankId: usedBankIds.length === 1 ? usedBankIds[0] : null,
      config: JSON.stringify(config),
      questionIds: JSON.stringify(picked.map((question) => question.id)),
      totalScore: picked.length,
    },
  });
  return { attemptId: attempt.id, count: picked.length };
}
