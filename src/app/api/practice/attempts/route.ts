import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { canAccessBank } from "@/lib/access";
import { pickPracticeQuestions, pickQuestionsForSections, loadQaConfig } from "@/lib/exam";
import { makeOptionOrder, normalizeType, parseOptions } from "@/lib/question";
import { getSetting } from "@/lib/settings";
import type { QuestionType } from "@/lib/constants";
import type { ExamSection, PracticeConfig } from "@/lib/types";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const user = auth.user;

  const body = await readJson<{
    mode?: "recite" | "practice" | "mock";
    bankIds?: string[];
    shuffleQuestions?: boolean;
    instantFeedback?: boolean;
    limit?: number;
    types?: string[];
    shuffleOptions?: boolean;
    sections?: ExamSection[];
    duration?: number;
    allowEarlySubmit?: boolean;
    antiCheat?: boolean;
  }>(request);

  const mode = body.mode === "recite" || body.mode === "mock" ? body.mode : "practice";
  const bankIds = Array.isArray(body.bankIds) ? [...new Set(body.bankIds.filter(Boolean))] : [];
  if (bankIds.length === 0) return fail("请选择题库");

  for (const bankId of bankIds) {
    if (!(await canAccessBank(user, bankId))) return fail("没有该题库的访问权限", 403);
  }

  const shuffleOptions = body.shuffleOptions !== false;
  const qaConfig = await loadQaConfig();
  void qaConfig;

  if (mode === "mock") {
    const sections = (body.sections || [])
      .map((section) => ({
        type: normalizeType(section.type) || ("single" as const),
        count: Math.max(0, Math.trunc(Number(section.count) || 0)),
        score: Math.max(0, Number(section.score) || 0),
      }))
      .filter((section) => section.count > 0);
    if (sections.length === 0) return fail("请至少配置一种题型的数量");

    const duration = Math.max(1, Math.trunc(Number(body.duration) || 60));
    const { items, missing } = await pickQuestionsForSections(bankIds, sections);
    if (missing.length > 0) {
      return fail(
        `题库题目不足：${missing
          .map((item) => `${item.label}需要 ${item.required} 道，现有 ${item.available} 道`)
          .join("；")}`
      );
    }
    if (items.length === 0) return fail("没有抽到题目");

    const optionOrders: Record<string, string[]> = {};
    for (const item of items) {
      optionOrders[item.question.id] = makeOptionOrder(item.question, shuffleOptions);
    }

    const totalScore = items.reduce((sum, item) => sum + item.score, 0);
    const config: PracticeConfig = {
      mode,
      bankIds,
      shuffleQuestions: true,
      limit: items.length,
      shuffleOptions,
      sections,
      duration,
      allowEarlySubmit: body.allowEarlySubmit !== false,
      antiCheat: body.antiCheat === true,
      optionOrders,
    };

    const attempt = await prisma.practiceAttempt.create({
      data: {
        userId: user.id,
        mode,
        bankId: bankIds.length === 1 ? bankIds[0] : null,
        config: JSON.stringify(config),
        questionIds: JSON.stringify(items.map((item) => item.question.id)),
        totalScore,
      },
    });
    return ok({ attemptId: attempt.id, mode });
  }

  const bankId = bankIds[0];
  const bank = await prisma.questionBank.findUnique({ where: { id: bankId } });
  if (!bank) return fail("题库不存在", 404);

  const limit = Math.max(1, Math.trunc(Number(body.limit) || 30));
  const [shuffleDefault, instantDefault] = await Promise.all([
    getSetting("practice.defaultShuffleQuestions", "true"),
    getSetting("practice.instantFeedback", "true"),
  ]);
  const shuffleQuestions =
    typeof body.shuffleQuestions === "boolean" ? body.shuffleQuestions : shuffleDefault !== "false";
  const instantFeedback =
    typeof body.instantFeedback === "boolean" ? body.instantFeedback : instantDefault !== "false";
  const types = Array.isArray(body.types)
    ? [
        ...new Set(
          body.types
            .map((type) => normalizeType(String(type)))
            .filter((type): type is QuestionType => type !== null)
        ),
      ]
    : [];
  const questions = await pickPracticeQuestions(bankId, limit, shuffleQuestions, types, user.id);
  if (questions.length === 0) return fail("所选题型暂无可用题目");

  const optionOrders: Record<string, string[]> = {};
  for (const question of questions) {
    optionOrders[question.id] = makeOptionOrder(question, shuffleOptions);
  }

  const config: PracticeConfig = {
    mode,
    bankIds,
    shuffleQuestions,
    limit,
    shuffleOptions,
    optionOrders,
    instantFeedback,
  };

  const attempt = await prisma.practiceAttempt.create({
    data: {
      userId: user.id,
      mode,
      bankId,
      config: JSON.stringify(config),
      questionIds: JSON.stringify(questions.map((question) => question.id)),
      totalScore: questions.length,
    },
  });

  return ok({ attemptId: attempt.id, mode });
}
