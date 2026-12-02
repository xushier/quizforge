import type { Question } from "@prisma/client";
import { prisma } from "./db";
import { questionFingerprint } from "./fingerprint";
import { parseOptions, parseStoredAnswer, serializeAnswer } from "./question";
import { safeJson, shuffle } from "./utils";

export type DeriveRule =
  | { mode: "judge"; optionKey: string }
  | { mode: "fill"; optionKey?: string; keyword?: string }
  | { mode: "choice"; keywords: string[]; distractors: string[]; choiceType: "single" | "multiple" };

export interface DerivedFields {
  type: string;
  content: string;
  options: string;
  answer: string;
  analysis: string;
  tags: string;
  difficulty: number;
  fingerprint: string;
}

function buildOptions(options: Array<{ text: string; correct?: boolean }>) {
  const shuffled = shuffle(options);
  const keys = "ABCDEFGH".split("").slice(0, shuffled.length);
  return shuffled.map((option, index) => ({
    key: keys[index],
    text: option.text,
    correct: !!option.correct,
  }));
}

/** 根据父题与规则生成派生题内容。 */
export function applyDeriveRule(
  parent: Pick<Question, "type" | "content" | "options" | "answer" | "analysis" | "tags" | "difficulty">,
  rule: DeriveRule
): { fields?: DerivedFields; error?: string } {
  const parentOptions = parseOptions(parent.options);
  const parentAnswer = parseStoredAnswer(parent.type, parent.answer);

  if (rule.mode === "judge") {
    if (!["single", "multiple"].includes(parent.type)) {
      return { error: "只有单选题或多选题可以派生判断题" };
    }
    const option = parentOptions.find((item) => item.key.toUpperCase() === rule.optionKey.toUpperCase());
    if (!option) return { error: "选项不存在" };
    const correctKeys = Array.isArray(parentAnswer)
      ? (parentAnswer as string[]).map((key) => key.toUpperCase())
      : [String(parentAnswer).toUpperCase()];
    const isCorrect = correctKeys.includes(option.key.toUpperCase());
    const fields: DerivedFields = {
      type: "judge",
      content: option.text,
      options: "[]",
      answer: serializeAnswer("judge", isCorrect),
      analysis: parent.analysis,
      tags: parent.tags,
      difficulty: parent.difficulty,
      fingerprint: questionFingerprint("judge", option.text, []),
    };
    return { fields };
  }

  if (rule.mode === "fill") {
    if (!["single", "multiple"].includes(parent.type)) {
      return { error: "只有单选题或多选题可以派生填空题" };
    }
    let keyword = (rule.keyword || "").trim();
    const optionKey = (rule.optionKey || "").trim();
    if (!keyword && optionKey) {
      const option = parentOptions.find((item) => item.key.toUpperCase() === optionKey.toUpperCase());
      keyword = option?.text || "";
    }
    if (!keyword) return { error: "请选择要挖空的选项或填写挖空内容" };
    const content = parent.content.includes(keyword)
      ? parent.content.replace(keyword, "____")
      : `${parent.content}\n\n填空：____`;
    const fields: DerivedFields = {
      type: "fill",
      content,
      options: "[]",
      answer: serializeAnswer("fill", [keyword]),
      analysis: parent.analysis,
      tags: parent.tags,
      difficulty: parent.difficulty,
      fingerprint: questionFingerprint("fill", content, []),
    };
    return { fields };
  }

  if (parent.type !== "judge") {
    return { error: "只有判断题可以派生为选择题" };
  }
  const keywords = rule.keywords.map((item) => item.trim()).filter(Boolean);
  const distractors = rule.distractors.map((item) => item.trim()).filter(Boolean);
  if (keywords.length === 0) return { error: "请填写题干中要挖空的关键词" };
  if (rule.choiceType === "single" && keywords.length !== 1) {
    return { error: "单选题需要一个正确关键词" };
  }
  if (rule.choiceType === "multiple" && keywords.length < 2) {
    return { error: "多选题需要至少两个正确关键词" };
  }
  if (distractors.length === 0) return { error: "请至少填写一个干扰项" };

  let content = parent.content;
  for (const keyword of keywords) {
    if (!content.includes(keyword)) {
      return { error: `题干中未找到关键词「${keyword}」` };
    }
    content = content.replace(keyword, "____");
  }

  const builtOptions = buildOptions([
    ...keywords.map((text) => ({ text, correct: true })),
    ...distractors.map((text) => ({ text, correct: false })),
  ]);
  if (builtOptions.length > 8) return { error: "选项最多 8 个" };
  const correctKeys = builtOptions.filter((option) => option.correct).map((option) => option.key);
  const fields: DerivedFields = {
    type: rule.choiceType,
    content,
    options: JSON.stringify(builtOptions.map(({ key, text }) => ({ key, text }))),
    answer: serializeAnswer(rule.choiceType, rule.choiceType === "single" ? correctKeys[0] : correctKeys),
    analysis: parent.analysis,
    tags: parent.tags,
    difficulty: parent.difficulty,
    fingerprint: questionFingerprint(
      rule.choiceType,
      content,
      builtOptions.map(({ key, text }) => ({ key, text }))
    ),
  };
  return { fields };
}

/**
 * 父题修改后同步全部派生题（含多级派生）。
 */
export async function syncDerivedDescendants(parentId: string, visited = new Set<string>()) {
  if (visited.has(parentId)) return;
  visited.add(parentId);
  const parent = await prisma.question.findUnique({ where: { id: parentId } });
  if (!parent) return;
  const children = await prisma.question.findMany({ where: { parentId } });
  for (const child of children) {
    const rule = safeJson<DeriveRule | null>(child.deriveRule || "", null);
    if (rule) {
      const { fields } = applyDeriveRule(parent, rule);
      if (fields) {
        await prisma.question.update({
          where: { id: child.id },
          data: {
            type: fields.type,
            content: fields.content,
            options: fields.options,
            answer: fields.answer,
            analysis: fields.analysis,
            tags: fields.tags,
            difficulty: fields.difficulty,
            fingerprint: fields.fingerprint,
          },
        });
      }
    }
    await syncDerivedDescendants(child.id, visited);
  }
}
