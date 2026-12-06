import type { Question } from "@prisma/client";
import { TYPE_LABELS, type QuestionType } from "./constants";
import type { AnalysisSource, GradeDetail, Option, QaScoreConfig, QuestionDTO } from "./types";
import { textSimilarity } from "./similarity";
import { normalizeTextForCompare, safeJson, shuffleWithSeed } from "./utils";

export function normalizeType(value: string): QuestionType | null {
  const raw = (value || "").trim().toLowerCase();
  const map: Record<string, QuestionType> = {
    single: "single",
    "1": "single",
    "单选": "single",
    "单选题": "single",
    multiple: "multiple",
    "2": "multiple",
    "多选": "multiple",
    "多选题": "multiple",
    judge: "judge",
    "3": "judge",
    "判断": "judge",
    "判断题": "judge",
    fill: "fill",
    "4": "fill",
    "填空": "fill",
    "填空题": "fill",
    qa: "qa",
    "5": "qa",
    "问答": "qa",
    "问答题": "qa",
    "简答": "qa",
    "简答题": "qa",
  };
  return map[raw] || null;
}

export function normalizeOptions(input: unknown): Option[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item, index) => {
      if (typeof item === "string") {
        const match = item.match(/^\s*([A-Ha-h])[.、．:：)）]\s*(.*)$/);
        if (match) return { key: match[1].toUpperCase(), text: match[2].trim() };
        return { key: String.fromCharCode(65 + index), text: item.trim() };
      }
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        return {
          key: String(obj.key || obj.label || String.fromCharCode(65 + index)).trim().toUpperCase(),
          text: String(obj.text || obj.value || obj.content || "").trim(),
        };
      }
      return null;
    })
    .filter((item): item is Option => !!item && !!item.text)
    .slice(0, 8);
}

export function parseOptions(raw: string): Option[] {
  return normalizeOptions(safeJson<unknown>(raw, []));
}

export function normalizeJudge(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return null;
  if (["true", "1", "正确", "对", "是", "√", "t", "yes", "y"].includes(text)) return true;
  if (["false", "0", "错误", "错", "否", "×", "x", "f", "no", "n"].includes(text)) return false;
  return null;
}

function toKeyArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim().toUpperCase()).filter(Boolean);
  const text = String(value ?? "").trim();
  if (!text) return [];
  if (/^[A-Ha-h]{2,}$/.test(text)) return text.toUpperCase().split("");
  return text
    .split(/[,，、\s]+/)
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
}

function toFillArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  const text = String(value ?? "");
  if (!text) return [];
  return text.split(/\|\|\||\n/).map((item) => item.trim());
}

/**
 * 将数据库中的 answer 字段还原为结构化答案。
 * 兼容历史数据中未 JSON 序列化的纯文本答案。
 */
export function parseStoredAnswer(type: string, raw: string): unknown {
  let value: unknown = raw;
  if (typeof raw === "string" && raw.length > 0) {
    try {
      value = JSON.parse(raw);
    } catch {
      value = raw;
    }
  }
  if (type === "single") {
    if (Array.isArray(value)) return String(value[0] ?? "");
    return String(value ?? "");
  }
  if (type === "multiple") return toKeyArray(value);
  if (type === "judge") return normalizeJudge(value) ? "true" : "false";
  if (type === "fill") return toFillArray(value);
  if (type === "qa") {
    if (Array.isArray(value)) return value.join("\n");
    return String(value ?? "");
  }
  return value;
}

export function serializeAnswer(type: string, value: unknown): string {
  if (type === "single") return JSON.stringify(String(Array.isArray(value) ? value[0] : value ?? "").trim());
  if (type === "multiple") return JSON.stringify(toKeyArray(value));
  if (type === "judge") {
    const judge = normalizeJudge(value);
    return JSON.stringify(judge === null ? "true" : judge ? "true" : "false");
  }
  if (type === "fill") return JSON.stringify(toFillArray(value).map((item) => item.trim()));
  return JSON.stringify(String(value ?? ""));
}

export function isAnswerEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.filter((item) => String(item).trim()).length === 0;
  return String(value).trim() === "";
}

export function getFillAnswers(answer: unknown): string[] {
  return toFillArray(answer);
}

export function formatAnswerDisplay(type: string, rawAnswer: string, options: Option[]): string {
  const answer = parseStoredAnswer(type, rawAnswer);
  const keyText = (key: string) => {
    const option = options.find((item) => item.key === key.toUpperCase());
    return option ? `${key}. ${option.text}` : key;
  };
  switch (type) {
    case "single":
      return keyText(String(answer));
    case "multiple":
      return (answer as string[]).map(keyText).join("；");
    case "judge":
      return String(answer) === "true" ? "正确" : "错误";
    case "fill":
      return (answer as string[]).map((item, index) => `第 ${index + 1} 空：${item}`).join("；");
    case "qa":
      return String(answer);
    default:
      return String(answer);
  }
}

export function isCorrectOption(question: { type: string; answer: string; options: string }, optionKey: string) {
  const answer = parseStoredAnswer(question.type, question.answer);
  if (question.type === "single") return String(answer).toUpperCase() === optionKey.toUpperCase();
  if (question.type === "multiple") return (answer as string[]).includes(optionKey.toUpperCase());
  return false;
}

export function isQuestionAnswered(type: string, value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (type === "multiple" || type === "fill") return Array.isArray(value) ? value.some((item) => String(item).trim()) : String(value).trim().length > 0;
  return String(value).trim().length > 0;
}

export interface GradeOutcome {
  correct: boolean;
  ratio: number;
  similarity?: number;
  level?: "excellent" | "good" | "fair" | "pass" | "fail";
}

export function gradeAnswer(
  question: { type: string; answer: string },
  userAnswer: unknown,
  qaConfig: QaScoreConfig
): GradeOutcome {
  const type = question.type;
  const expected = parseStoredAnswer(type, question.answer);

  if (type === "single") {
    const actual = String(userAnswer ?? "").trim().toUpperCase();
    return { correct: actual !== "" && actual === String(expected).toUpperCase(), ratio: actual && actual === String(expected).toUpperCase() ? 1 : 0 };
  }

  if (type === "multiple") {
    const expectedKeys = (expected as string[]).map((item) => item.toUpperCase()).sort();
    const actualKeys = toKeyArray(userAnswer).sort();
    const equal = expectedKeys.length > 0 && expectedKeys.length === actualKeys.length && expectedKeys.every((key, index) => key === actualKeys[index]);
    return { correct: equal, ratio: equal ? 1 : 0 };
  }

  if (type === "judge") {
    const actual = normalizeJudge(userAnswer);
    const equal = actual !== null && actual === (String(expected) === "true");
    return { correct: equal, ratio: equal ? 1 : 0 };
  }

  if (type === "fill") {
    const expectedBlanks = toFillArray(expected);
    const actualBlanks = toFillArray(userAnswer);
    if (expectedBlanks.length === 0 || actualBlanks.length === 0) return { correct: false, ratio: 0 };
    if (expectedBlanks.length !== actualBlanks.length) return { correct: false, ratio: 0 };
    const allMatch = expectedBlanks.every((expectedOne, index) => {
      const candidates = expectedOne.split("|").map((item) => normalizeTextForCompare(item)).filter(Boolean);
      const actual = normalizeTextForCompare(actualBlanks[index] || "");
      return actual !== "" && candidates.some((candidate) => candidate === actual);
    });
    return { correct: allMatch, ratio: allMatch ? 1 : 0 };
  }

  if (type === "qa") {
    const reference = String(expected ?? "");
    const actual = String(userAnswer ?? "");
    const similarity = textSimilarity(actual, reference);
    let level: "excellent" | "good" | "fair" | "pass" | "fail" = "fail";
    let ratio = qaConfig.failScore / 100;
    if (similarity >= qaConfig.excellentThreshold) {
      level = "excellent";
      ratio = qaConfig.excellentScore / 100;
    } else if (similarity >= qaConfig.goodThreshold) {
      level = "good";
      ratio = qaConfig.goodScore / 100;
    } else if (similarity >= qaConfig.fairThreshold) {
      level = "fair";
      ratio = qaConfig.fairScore / 100;
    } else if (similarity >= qaConfig.passThreshold) {
      level = "pass";
      ratio = qaConfig.passScore / 100;
    }
    return { correct: level !== "fail", ratio, similarity, level };
  }

  return { correct: false, ratio: 0 };
}

export function buildGradeDetail(
  question: Pick<Question, "id" | "type" | "answer" | "analysis">,
  userAnswer: unknown,
  maxScore: number,
  qaConfig: QaScoreConfig
): GradeDetail {
  const outcome = gradeAnswer(question, userAnswer, qaConfig);
  return {
    questionId: question.id,
    type: question.type as QuestionType,
    correct: outcome.correct,
    ratio: outcome.ratio,
    score: Math.round(outcome.ratio * maxScore * 100) / 100,
    maxScore,
    userAnswer,
    correctAnswer: parseStoredAnswer(question.type, question.answer),
    analysis: question.analysis || "",
    similarity: outcome.similarity,
    level: outcome.level,
  };
}

export function toQuestionDTO(
  question: Pick<
    Question,
    "id" | "bankId" | "type" | "content" | "options" | "analysis" | "analysisSources" | "answer" | "difficulty" | "tags"
  >,
  options?: {
    reveal?: boolean;
    favorite?: boolean;
    wrongCount?: number;
    optionOrder?: string[];
    bankName?: string;
    score?: number;
  }
): QuestionDTO {
  const reveal = options?.reveal ?? true;
  return {
    id: question.id,
    bankId: question.bankId,
    bankName: options?.bankName,
    type: question.type as QuestionType,
    content: question.content,
    options: parseOptions(question.options),
    analysis: reveal ? question.analysis : undefined,
    analysisSources: reveal ? safeJson<AnalysisSource[]>(question.analysisSources, []) : undefined,
    answer: reveal ? parseStoredAnswer(question.type, question.answer) : undefined,
    difficulty: question.difficulty,
    tags: safeJson<string[]>(question.tags, []),
    favorite: options?.favorite,
    wrongCount: options?.wrongCount,
    optionOrder: options?.optionOrder,
    score: options?.score,
  };
}

export function makeOptionOrder(question: { id: string; type: string; options: string }, shuffleOptions: boolean) {
  const options = parseOptions(question.options);
  const keys = options.map((item) => item.key);
  if (!shuffleOptions) return keys;
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys;
}

/** 按考生与题目生成稳定的选项顺序，保证考试作答页与结果页一致。 */
export function makeOptionOrderWithSeed(
  question: { options: string },
  shuffleOptions: boolean,
  seed: string
) {
  const keys = parseOptions(question.options).map((item) => item.key);
  if (!shuffleOptions || keys.length < 2) return undefined;
  return shuffleWithSeed(keys, seed);
}

export function typeLabel(type: string): string {
  return TYPE_LABELS[type as QuestionType] || type;
}

/** 校验管理员手动录入/编辑的题目并生成存储格式。 */
export function validateQuestionInput(
  typeRaw: string,
  contentRaw: string,
  optionsRaw: unknown,
  answerRaw: unknown
): { error?: string; type?: QuestionType; content?: string; options?: Option[]; answer?: string } {
  const type = normalizeType(typeRaw);
  const content = String(contentRaw ?? "").trim();
  if (!type) return { error: "题型不正确" };
  if (!content) return { error: "题干不能为空" };

  const options = normalizeOptions(optionsRaw);

  if (type === "single" || type === "multiple") {
    if (options.length < 2) return { error: "选择题至少需要两个选项" };
    const keys = type === "single" ? toKeyArray(answerRaw).slice(0, 1) : toKeyArray(answerRaw);
    if (keys.length === 0) return { error: "请选择正确答案" };
    const validKeys = new Set(options.map((option) => option.key));
    if (keys.some((key) => !validKeys.has(key))) return { error: "答案不在选项中" };
    return { type, content, options, answer: serializeAnswer(type, type === "single" ? keys[0] : keys) };
  }

  if (type === "judge") {
    const judge = normalizeJudge(answerRaw);
    if (judge === null) return { error: "判断题答案必须为正确或错误" };
    return { type, content, options: [], answer: serializeAnswer(type, judge) };
  }

  if (type === "fill") {
    const blanks = toFillArray(answerRaw).map((item) => item.trim()).filter(Boolean);
    if (blanks.length === 0) return { error: "请填写至少一个空格的答案" };
    return { type, content, options: [], answer: serializeAnswer(type, blanks) };
  }

  const reference = String(answerRaw ?? "").trim();
  if (!reference) return { error: "问答题需要填写参考答案" };
  return { type, content, options: [], answer: serializeAnswer(type, reference) };
}

export function answersEqual(type: string, rawA: string, rawB: string): boolean {
  const a = parseStoredAnswer(type, rawA);
  const b = parseStoredAnswer(type, rawB);
  return JSON.stringify(a) === JSON.stringify(b);
}
