import type { Question } from "@prisma/client";
import { prisma } from "./db";
import { TYPE_ORDER, type QuestionType } from "./constants";
import type { ExamSection, QaScoreConfig } from "./types";
import { shuffle, safeJson } from "./utils";
import { buildGradeDetail, isQuestionAnswered, typeLabel } from "./question";
import { getSettings } from "./settings";

export interface PickedQuestion {
  question: Question;
  score: number;
}

export interface SectionMissing {
  type: QuestionType;
  label: string;
  required: number;
  available: number;
}

export async function loadQaConfig(): Promise<QaScoreConfig> {
  const settings = await getSettings();
  return {
    excellentThreshold: Number(settings["practice.qaExcellentThreshold"] || 85),
    goodThreshold: Number(settings["practice.qaGoodThreshold"] || 60),
    fairThreshold: Number(settings["practice.qaFairThreshold"] || 40),
    passThreshold: Number(settings["practice.qaPassThreshold"] || 20),
    excellentScore: Number(settings["practice.qaExcellentScore"] || 100),
    goodScore: Number(settings["practice.qaGoodScore"] || 60),
    fairScore: Number(settings["practice.qaFairScore"] || 40),
    passScore: Number(settings["practice.qaPassScore"] || 20),
    failScore: Number(settings["practice.qaFailScore"] || 0),
  };
}

export async function pickQuestionsForSections(bankIds: string[], sections: ExamSection[]) {
  const items: PickedQuestion[] = [];
  const missing: SectionMissing[] = [];

  for (const section of sections) {
    const count = Math.max(0, Math.trunc(section.count || 0));
    if (count <= 0) continue;
    const pool = await prisma.question.findMany({
      where: { bankId: { in: bankIds }, type: section.type, status: "active" },
    });
    const picked = shuffle(pool).slice(0, count);
    if (picked.length < count) {
      missing.push({
        type: section.type,
        label: typeLabel(section.type),
        required: count,
        available: picked.length,
      });
    }
    for (const question of picked) {
      items.push({ question, score: Math.max(0, Number(section.score) || 0) });
    }
  }

  return { items, missing };
}

export async function pickPracticeQuestions(
  bankId: string,
  limit: number,
  shuffleQuestions: boolean,
  types: QuestionType[] = [],
  userId?: string
) {
  const pool = await prisma.question.findMany({
    where: {
      bankId,
      status: "active",
      ...(types.length > 0 ? { type: { in: types } } : {}),
    },
  });

  // 统计该用户在该题库的历史做题频率，优先抽取频率最低的题目
  const frequency = new Map<string, number>();
  if (userId) {
    const history = await prisma.practiceAttempt.findMany({
      where: { userId, bankId, status: "submitted" },
      orderBy: { finishedAt: "desc" },
      take: 200,
      select: { questionIds: true },
    });
    for (const attempt of history) {
      for (const id of safeJson<string[]>(attempt.questionIds, [])) {
        frequency.set(id, (frequency.get(id) || 0) + 1);
      }
    }
  }

  // 先确定基础顺序：乱序时随机打乱，否则按题型与创建时间排序
  const ordered = shuffleQuestions
    ? shuffle(pool)
    : pool.sort(
        (a, b) =>
          (TYPE_ORDER[a.type as QuestionType] ?? 9) - (TYPE_ORDER[b.type as QuestionType] ?? 9) ||
          a.createdAt.getTime() - b.createdAt.getTime()
      );

  // 稳定排序：做题次数少的优先，同频次内保持基础顺序（乱序时即随机）
  if (frequency.size > 0) {
    ordered.sort((a, b) => (frequency.get(a.id) || 0) - (frequency.get(b.id) || 0));
  }

  return limit > 0 ? ordered.slice(0, limit) : ordered;
}

export interface GradedSet {
  totalScore: number;
  maxScore: number;
  details: ReturnType<typeof buildGradeDetail>[];
  sectionScores: Record<string, number>;
  correctCount: number;
  answeredCount: number;
}

export function gradeQuestionSet(
  items: PickedQuestion[],
  answers: Record<string, unknown>,
  qaConfig: QaScoreConfig
): GradedSet {
  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let answeredCount = 0;
  const sectionScores: Record<string, number> = {};
  const details: ReturnType<typeof buildGradeDetail>[] = [];

  for (const item of items) {
    const userAnswer = answers[item.question.id];
    const answered = isQuestionAnswered(item.question.type, userAnswer);
    const detail = buildGradeDetail(item.question, userAnswer, item.score, qaConfig);
    if (!answered) {
      detail.correct = false;
      detail.ratio = 0;
      detail.score = 0;
    }
    details.push(detail);
    maxScore += item.score;
    totalScore += detail.score;
    if (answered) answeredCount++;
    if (detail.correct && answered) correctCount++;
    sectionScores[item.question.type] = (sectionScores[item.question.type] || 0) + detail.score;
  }

  return {
    totalScore: Math.round(totalScore * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
    details,
    sectionScores,
    correctCount,
    answeredCount,
  };
}

const REVIEW_INTERVALS = [1, 3, 7];

/** 记录错题与掌握度：答错清零重来，连续答对达到阈值后标记为已掌握。 */
export async function recordWrongQuestions(
  userId: string,
  details: Array<{ questionId: string; type: string; correct: boolean; userAnswer: unknown }>,
  mode: "practice" | "mock" | "exam"
) {
  const settings = await getSettings();
  const masteryStreak = Math.max(1, Number(settings["practice.masteryStreak"]) || 3);
  const now = new Date();
  const wrongItems = details.filter(
    (detail) => !detail.correct && isQuestionAnswered(detail.type, detail.userAnswer)
  );
  for (const detail of wrongItems) {
    const existing = await prisma.wrongQuestion.findUnique({
      where: { userId_questionId: { userId, questionId: detail.questionId } },
    });
    if (existing) {
      await prisma.wrongQuestion.update({
        where: { id: existing.id },
        data: {
          wrongCount: { increment: 1 },
          mode,
          streak: 0,
          masteredAt: null,
          lastWrongAt: now,
          lastPracticedAt: now,
          nextReviewAt: new Date(now.getTime() + REVIEW_INTERVALS[0] * 24 * 60 * 60 * 1000),
        },
      });
    } else {
      await prisma.wrongQuestion.create({
        data: {
          userId,
          questionId: detail.questionId,
          mode,
          wrongCount: 1,
          streak: 0,
          lastPracticedAt: now,
          nextReviewAt: new Date(now.getTime() + REVIEW_INTERVALS[0] * 24 * 60 * 60 * 1000),
        },
      });
    }
  }

  // 答对已有错题记录的题目时推进掌握进度；未收录过的答对题目不创建记录
  const correctItems = details.filter(
    (detail) => detail.correct && isQuestionAnswered(detail.type, detail.userAnswer)
  );
  for (const detail of correctItems) {
    const existing = await prisma.wrongQuestion.findUnique({
      where: { userId_questionId: { userId, questionId: detail.questionId } },
    });
    if (!existing) continue;
    if (existing.masteredAt) {
      await prisma.wrongQuestion.update({
        where: { id: existing.id },
        data: { lastPracticedAt: now },
      });
      continue;
    }
    const streak = existing.streak + 1;
    const mastered = streak >= masteryStreak;
    await prisma.wrongQuestion.update({
      where: { id: existing.id },
      data: {
        streak,
        masteredAt: mastered ? now : null,
        lastPracticedAt: now,
        nextReviewAt: mastered
          ? null
          : new Date(
              now.getTime() +
                REVIEW_INTERVALS[Math.min(streak, REVIEW_INTERVALS.length) - 1] * 24 * 60 * 60 * 1000
            ),
      },
    });
  }

  return wrongItems.length;
}
