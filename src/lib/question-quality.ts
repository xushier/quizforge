import type { Question } from "@prisma/client";
import { prisma } from "./db";
import { extractAnalysisAnswer } from "./answer-analysis";
import { parseOptions, parseStoredAnswer } from "./question";

export type QualityIssueLevel = "error" | "warning";

export interface QualityIssue {
  level: QualityIssueLevel;
  kind: "duplicate" | "conflict" | "missing_analysis" | "option" | "answer_analysis";
  message: string;
}

export interface QuestionQualityRow {
  id: string;
  content: string;
  type: string;
  status: string;
  issues: QualityIssue[];
}

export interface BankQualityReport {
  rows: QuestionQualityRow[];
  total: number;
  issueCount: number;
  summary: Record<QualityIssue["kind"], number>;
}

function normalizeContent(content: string) {
  return content.replace(/\s+/g, "").toLowerCase();
}

function answerSignature(type: string, answer: string) {
  const parsed = parseStoredAnswer(type, answer);
  return JSON.stringify(parsed ?? null);
}

/** 检查题库质量：重复、答案冲突、解析缺失、选项异常。 */
export async function inspectBankQuality(bankId: string): Promise<BankQualityReport> {
  const questions = await prisma.question.findMany({
    where: { bankId },
    orderBy: { createdAt: "asc" },
  });

  const fingerprintMap = new Map<string, Question[]>();
  const contentMap = new Map<string, Question[]>();
  for (const question of questions) {
    if (question.fingerprint) {
      const list = fingerprintMap.get(question.fingerprint) || [];
      list.push(question);
      fingerprintMap.set(question.fingerprint, list);
    }
    const key = normalizeContent(question.content);
    if (key) {
      const list = contentMap.get(key) || [];
      list.push(question);
      contentMap.set(key, list);
    }
  }

  const summary: Record<QualityIssue["kind"], number> = {
    duplicate: 0,
    conflict: 0,
    missing_analysis: 0,
    option: 0,
    answer_analysis: 0,
  };

  const rows: QuestionQualityRow[] = questions.map((question) => {
    const issues: QualityIssue[] = [];
    const options = parseOptions(question.options);
    const contentKey = normalizeContent(question.content);

    if (!question.analysis.trim()) {
      issues.push({ level: "warning", kind: "missing_analysis", message: "缺少解析" });
    }

    const contentGroup = contentMap.get(contentKey) || [];
    if (contentGroup.length > 1) {
      const signatures = new Set(contentGroup.map((item) => answerSignature(item.type, item.answer)));
      if (signatures.size > 1) {
        issues.push({
          level: "error",
          kind: "conflict",
          message: `与同题干题目答案不一致（共 ${contentGroup.length} 道）`,
        });
      } else {
        const fingerprintGroup = fingerprintMap.get(question.fingerprint) || [];
        if (fingerprintGroup.length > 1) {
          issues.push({
            level: "warning",
            kind: "duplicate",
            message: `与 ${fingerprintGroup.length - 1} 道题目重复`,
          });
        } else {
          issues.push({
            level: "warning",
            kind: "duplicate",
            message: `存在 ${contentGroup.length - 1} 道同题干题目`,
          });
        }
      }
    }

    if (question.type === "single" || question.type === "multiple") {
      if (options.length < 2) {
        issues.push({ level: "error", kind: "option", message: "选择题选项少于 2 个" });
      }
      const keys = options.map((option) => option.key.toUpperCase());
      if (new Set(keys).size !== keys.length) {
        issues.push({ level: "error", kind: "option", message: "存在重复的选项字母" });
      }
      const texts = options.map((option) => normalizeContent(option.text));
      if (new Set(texts).size !== texts.length) {
        issues.push({ level: "warning", kind: "option", message: "存在内容重复的选项" });
      }
      const answer = parseStoredAnswer(question.type, question.answer);
      const answerKeys = Array.isArray(answer) ? answer.map(String) : [String(answer ?? "")];
      const validKeys = new Set(keys);
      if (answerKeys.some((key) => !validKeys.has(key.toUpperCase()))) {
        issues.push({ level: "error", kind: "option", message: "答案不在选项中" });
      }
      if (question.type === "multiple" && answerKeys.filter(Boolean).length < 2) {
        issues.push({ level: "warning", kind: "option", message: "多选题答案少于 2 项" });
      }

      // 解析给出的结论与存储答案不一致时给出提示，供人工复核
      const storedKeys = [...new Set(answerKeys.map((key) => key.toUpperCase()).filter((key) => validKeys.has(key)))].sort();
      const claimedKeys = extractAnalysisAnswer(question.analysis, question.type)?.filter((key) => validKeys.has(key)) ?? null;
      if (storedKeys.length > 0 && claimedKeys && claimedKeys.length > 0 && claimedKeys.join("") !== storedKeys.join("")) {
        issues.push({
          level: "warning",
          kind: "answer_analysis",
          message: `解析结论为 ${claimedKeys.join("、")}，与答案 ${storedKeys.join("、")} 不一致`,
        });
      }
    } else if (options.length > 0) {
      issues.push({ level: "warning", kind: "option", message: "非选择题不应包含选项" });
    }

    if (question.type === "fill") {
      const blanks = (question.content.match(/_{2,}|＿{2,}/g) || []).length;
      const answer = parseStoredAnswer("fill", question.answer);
      const answerCount = Array.isArray(answer) ? answer.filter(Boolean).length : 0;
      if (answerCount === 0) {
        issues.push({ level: "error", kind: "option", message: "填空题缺少答案" });
      } else if (blanks > 0 && blanks !== answerCount) {
        issues.push({
          level: "warning",
          kind: "option",
          message: `空格数（${blanks}）与答案数（${answerCount}）不一致`,
        });
      }
    }

    for (const issue of issues) summary[issue.kind]++;
    return {
      id: question.id,
      content: question.content,
      type: question.type,
      status: question.status,
      issues,
    };
  });

  const withIssues = rows.filter((row) => row.issues.length > 0);
  return {
    rows: withIssues,
    total: questions.length,
    issueCount: withIssues.length,
    summary,
  };
}
