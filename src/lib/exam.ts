import type { Question } from "@prisma/client";
import { prisma } from "./db";
import { TYPE_ORDER, type QuestionType } from "./constants";
import type { ExamSection, QaScoreConfig } from "./types";
import { shuffle } from "./utils";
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
  types: QuestionType[] = []
) {
  const pool = await prisma.question.findMany({
    where: {
      bankId,
      status: "active",
      ...(types.length > 0 ? { type: { in: types } } : {}),
    },
  });
  const sorted = pool.sort(
    (a, b) =>
      (TYPE_ORDER[a.type as QuestionType] ?? 9) - (TYPE_ORDER[b.type as QuestionType] ?? 9) ||
      a.createdAt.getTime() - b.createdAt.getTime()
  );
  if (shuffleQuestions) {
    const mixed = shuffle(sorted);
    return limit > 0 ? mixed.slice(0, limit) : mixed;
  }
  return limit > 0 ? sorted.slice(0, limit) : sorted;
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

export async function recordWrongQuestions(
  userId: string,
  details: Array<{ questionId: string; type: string; correct: boolean; userAnswer: unknown }>,
  mode: "practice" | "mock" | "exam"
) {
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
          lastWrongAt: new Date(),
        },
      });
    } else {
      await prisma.wrongQuestion.create({
        data: {
          userId,
          questionId: detail.questionId,
          mode,
          wrongCount: 1,
        },
      });
    }
  }
  return wrongItems.length;
}
