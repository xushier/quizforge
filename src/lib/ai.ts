import { INLINE_ANSWER_RULES, type AIConfig } from "./settings";
import type { AnalysisSource, ImportDraft } from "./types";
import { normalizeAIDraft } from "./import-parse";
import { splitQuestionBlocks } from "./file-text";
import { questionFingerprint } from "./fingerprint";
import { normalizeOptions } from "./question";

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

function joinUrl(base: string, path: string) {
  const trimmed = base.replace(/\/+$/, "");
  if (trimmed.endsWith(path)) return trimmed;
  return `${trimmed}${path}`;
}

function withInlineAnswerRules(prompt: string) {
  if (prompt.includes("题干内嵌答案处理")) return prompt;
  return `${prompt}\n\n${INLINE_ANSWER_RULES}\n\n仅输出 JSON，不要输出任何解释或 Markdown 代码块标记。`;
}

async function callAI(
  config: AIConfig,
  systemPrompt: string,
  parts: ContentPart[],
  options?: { model?: string; maxTokens?: number }
): Promise<string> {
  const model = options?.model || config.model;
  const maxTokens = options?.maxTokens || 8192;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180_000);

  try {
    if (config.provider === "anthropic") {
      const url = joinUrl(config.baseUrl, config.baseUrl.includes("/v1") ? "/messages" : "/v1/messages");
      const content = parts.map((part) =>
        part.type === "text"
          ? { type: "text", text: part.text }
          : {
              type: "image",
              source: { type: "base64", media_type: part.mimeType, data: part.data },
            }
      );
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          system: systemPrompt,
          max_tokens: maxTokens,
          temperature: config.temperature,
          messages: [{ role: "user", content }],
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`AI 接口错误 (${response.status})：${detail.slice(0, 300)}`);
      }
      const data = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
      return (data.content || [])
        .filter((item) => item.type === "text")
        .map((item) => item.text || "")
        .join("");
    }

    const url = joinUrl(config.baseUrl, "/chat/completions");
    const content =
      parts.length === 1 && parts[0].type === "text"
        ? parts[0].text
        : parts.map((part) =>
            part.type === "text"
              ? { type: "text", text: part.text }
              : { type: "image_url", image_url: { url: `data:${part.mimeType};base64,${part.data}` } }
          );
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content },
        ],
        temperature: config.temperature,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`AI 接口错误 (${response.status})：${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ type: string; text?: string }> } }>;
    };
    const messageContent = data.choices?.[0]?.message?.content;
    if (Array.isArray(messageContent)) {
      return messageContent.map((item) => item.text || "").join("");
    }
    return messageContent || "";
  } finally {
    clearTimeout(timer);
  }
}

function tryParseJson(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** 从 AI 回复中稳健地提取 JSON。 */
export function extractJsonFromText(text: string): unknown | null {
  const cleaned = text
    .replace(/```json/gi, "```")
    .replace(/```/g, "")
    .trim();
  const direct = tryParseJson(cleaned);
  if (direct !== null) return direct;

  const starts: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "{" || cleaned[i] === "[") starts.push(i);
  }
  for (const start of starts.slice(0, 20)) {
    const open = cleaned[start];
    const close = open === "{" ? "}" : "]";
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < cleaned.length; i++) {
      const char = cleaned[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === open) depth++;
      else if (char === close) {
        depth--;
        if (depth === 0) {
          const parsed = tryParseJson(cleaned.slice(start, i + 1));
          if (parsed !== null) return parsed;
          break;
        }
      }
    }
  }
  return null;
}

/** 从被截断或部分损坏的 JSON 文本中，逐个抢救完整的题目对象。 */
function salvageQuestionObjects(text: string): Record<string, unknown>[] {
  const cleaned = text.replace(/```json/gi, "").replace(/```/g, "");
  const keyIndex = cleaned.search(/"questions"\s*:\s*\[/i);
  const arrayStart = keyIndex >= 0 ? cleaned.indexOf("[", keyIndex) : cleaned.indexOf("[");
  if (arrayStart < 0) return [];

  const results: Record<string, unknown>[] = [];
  let depth = 0;
  let objectStart = -1;
  let inString = false;
  let escaped = false;

  for (let i = arrayStart + 1; i < cleaned.length; i++) {
    const char = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") {
      if (depth === 0) objectStart = i;
      depth++;
    } else if (char === "}") {
      if (depth > 0) {
        depth--;
        if (depth === 0 && objectStart >= 0) {
          const parsed = tryParseJson(cleaned.slice(objectStart, i + 1));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            results.push(parsed as Record<string, unknown>);
          }
          objectStart = -1;
        }
      }
    } else if (char === "]" && depth === 0) {
      break;
    }
  }
  return results;
}

export async function testAIConnection(config: AIConfig): Promise<string> {
  return callAI(config, "你是一个连通性测试助手。", [{ type: "text", text: "请只回复：OK" }], {
    maxTokens: 16,
  });
}

/** 识别图片中的文字（用于知识文档 OCR）。 */
export async function ocrImageWithAI(
  config: AIConfig,
  imageBase64: string,
  imageMime: string
): Promise<string> {
  return callAI(
    config,
    "你是一名 OCR 文字识别助手。请完整提取图片中的全部文字内容，保持原有段落与层级，直接输出纯文本，不要添加解释。",
    [
      { type: "text", text: "请提取这张图片中的全部文字。" },
      { type: "image", data: imageBase64, mimeType: imageMime },
    ],
    { model: config.visionModel || config.model, maxTokens: 8192 }
  );
}

export interface AIExtractInput {
  text?: string;
  imageBase64?: string;
  imageMime?: string;
}

/** 调用 AI 从文本/图片提取题目，返回标准化草稿。 */
export async function extractQuestionsWithAI(
  config: AIConfig,
  input: AIExtractInput,
  options?: { onProgress?: (done: number, total: number) => void | Promise<void> }
): Promise<{ drafts: ImportDraft[]; warnings: string[] }> {
  const drafts: ImportDraft[] = [];
  const warnings: string[] = [];

  if (input.imageBase64 && input.imageMime) {
    const model = config.visionModel || config.model;
    const response = await callAI(
      config,
      withInlineAnswerRules(config.extractPrompt),
      [
        { type: "text", text: "请识别并提取这张图片中的全部题目，按要求输出 JSON。" },
        { type: "image", data: input.imageBase64, mimeType: input.imageMime },
      ],
      { model }
    );
    collectQuestions(response, drafts, warnings);
    await options?.onProgress?.(1, 1);
    return { drafts, warnings };
  }

  // 按题目边界切分，控制单次输出长度，避免回复被截断导致漏题
  const allChunks = splitQuestionBlocks(input.text || "", 1800);
  if (allChunks.length === 0) return { drafts, warnings };
  const chunks = allChunks.slice(0, 60);
  if (allChunks.length > chunks.length) {
    warnings.push(`文档较长，本次仅处理前 ${chunks.length}/${allChunks.length} 部分，其余内容请拆分后上传`);
  }

  // 各分段并行请求，避免串行等待；单段失败不影响其他分段结果
  const collected: Array<{ drafts: ImportDraft[]; warnings: string[] }> = new Array(chunks.length);
  let cursor = 0;
  let successCount = 0;
  let completed = 0;
  let firstError: unknown = null;

  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= chunks.length) return;
      const prompt =
        chunks.length > 1
          ? `以下是一份题库文档的第 ${index + 1}/${chunks.length} 部分。请只提取本部分中的全部题目，逐题输出，不要遗漏、合并或重复其他部分；题目信息不完整时也尽量按原文保留。\n\n${chunks[index]}`
          : chunks[index];
      const localDrafts: ImportDraft[] = [];
      const localWarnings: string[] = [];
      try {
        const response = await callAI(config, withInlineAnswerRules(config.extractPrompt), [{ type: "text", text: prompt }]);
        collectQuestions(response, localDrafts, localWarnings);
        collected[index] = { drafts: localDrafts, warnings: localWarnings };
        successCount++;
      } catch (error) {
        if (firstError === null) firstError = error;
        collected[index] = {
          drafts: [],
          warnings: [
            `第 ${index + 1}/${chunks.length} 部分识别失败：${
              error instanceof Error ? error.message : "未知错误"
            }`,
          ],
        };
      }
      completed++;
      try {
        await options?.onProgress?.(completed, chunks.length);
      } catch {
        // 进度上报失败不影响提取
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(6, chunks.length) }, () => worker()));

  if (successCount === 0) {
    throw firstError instanceof Error ? firstError : new Error("AI 识别失败");
  }
  for (const item of collected) {
    if (!item) continue;
    drafts.push(...item.drafts);
    warnings.push(...item.warnings);
  }

  const seen = new Set<string>();
  const unique = drafts.filter((draft) => {
    const fingerprint = questionFingerprint(draft.type, draft.content, normalizeOptions(draft.options));
    if (seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });
  return { drafts: unique, warnings };
}

function collectQuestions(response: string, drafts: ImportDraft[], warnings: string[]) {
  const parsed = extractJsonFromText(response);
  let list: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.questions)) list = obj.questions;
    else if (Array.isArray(obj.data)) list = obj.data;
  }

  // 回复被截断或整体 JSON 无效时，逐题抢救其中已完整输出的对象
  if (!list) {
    const salvaged = salvageQuestionObjects(response);
    if (salvaged.length > 0) {
      list = salvaged;
      warnings.push(`AI 输出不完整（可能超出长度限制或被截断），已提取其中 ${salvaged.length} 道完整题目`);
    }
  }

  if (!list) {
    if (parsed && typeof parsed === "object") {
      list = [parsed];
    } else {
      warnings.push("AI 返回内容无法解析为 JSON，已跳过该段内容");
      return;
    }
  }

  let skipped = 0;
  for (const item of list) {
    if (!item || typeof item !== "object") {
      skipped++;
      continue;
    }
    const draft = normalizeAIDraft(item as Record<string, unknown>);
    if (draft) drafts.push(draft);
    else skipped++;
  }
  if (skipped > 0) warnings.push(`有 ${skipped} 道题因格式不完整被跳过`);
}

/** 依据题目与知识片段调用 AI 生成解析；无依据时返回空字符串。 */
export async function generateAnalysisWithAI(
  config: AIConfig,
  question: { type: string; content: string; options: unknown },
  context: string,
  sources: AnalysisSource[] = []
): Promise<{ analysis: string; sources: AnalysisSource[] }> {
  const typeLabels: Record<string, string> = {
    single: "单选题",
    multiple: "多选题",
    judge: "判断题",
    fill: "填空题",
    qa: "问答题",
  };
  const optionText = Array.isArray(question.options)
    ? (question.options as Array<{ key: string; text: string }>)
        .map((option) => `${option.key}. ${option.text}`)
        .join("\n")
    : "";
  const prompt = `【题目类型】${typeLabels[question.type] || question.type}
【题干】${question.content}
${optionText ? `【选项】\n${optionText}\n` : ""}
【参考资料】
${context || "（无相关资料）"}`;

  const citationPrompt = `${config.analysisPrompt}

引用要求：
1. 参考资料以 [资料 N] 标注；请仅在资料足以支撑答案时撰写解析。
2. 只输出 JSON：{"analysis":"解析内容","sources":[用到的资料编号]}。
3. 资料不足时输出 {"analysis":"","sources":[]}；不要写“找不到”“资料不足”等过程说明。
4. 解析中不得使用选项字母（如 A、B、“故选 B”）指代答案，必须直接引用选项内容，避免选项乱序时产生歧义。`;

  const response = await callAI(config, citationPrompt, [{ type: "text", text: prompt }], {
    maxTokens: 1024,
  });
  const parsed = extractJsonFromText(response);
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    const analysis = typeof obj.analysis === "string" ? obj.analysis.trim() : "";
    if (!analysis || isUnsupportedAnalysis(analysis)) return { analysis: "", sources: [] };
    const picked: AnalysisSource[] = [];
    if (Array.isArray(obj.sources)) {
      const seen = new Set<number>();
      for (const item of obj.sources) {
        const index = Number(item);
        if (!Number.isInteger(index) || index < 1 || index > sources.length || seen.has(index)) continue;
        seen.add(index);
        picked.push(sources[index - 1]);
      }
    }
    return { analysis, sources: picked.length > 0 ? picked : sources };
  }
  const fallback = response.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  if (fallback.startsWith("{")) return { analysis: "", sources: [] };
  if (isUnsupportedAnalysis(fallback)) return { analysis: "", sources: [] };
  return { analysis: fallback, sources };
}

/** 视为“依据不足/可疑”的解析关键词，用于过滤与重新生成 */
/** 基于知识库资料生成新题（返回结构化草稿，由调用方校验去重后入库）。 */
export async function generateQuestionsWithAI(
  config: AIConfig,
  context: string,
  options: { count: number; types: string[]; difficulty: number; topic?: string }
): Promise<{ drafts: ImportDraft[]; warnings: string[] }> {
  const typeLabels: Record<string, string> = {
    single: "单选题",
    multiple: "多选题",
    judge: "判断题",
    fill: "填空题",
    qa: "问答题",
  };
  const typeText =
    options.types.length > 0
      ? options.types.map((type) => typeLabels[type] || type).join("、")
      : "单选题、多选题、判断题、填空题";
  const topic = (options.topic || "").trim();
  const prompt = `【参考资料】
${context}

请仅依据以上资料命题，共 ${options.count} 道，题型范围：${typeText}；难度：${options.difficulty}（1 易、2 中、3 难）。
${topic ? `命题主题：${topic}。\n` : ""}要求：
1. 题干表述完整、无歧义，不得与资料内容冲突，不得编造资料之外的事实。
2. 单选题提供 4 个选项，answer 为单个选项字母，如 "A"；多选题提供 4 个选项，answer 为字母数组，如 ["A","C"]。
3. 判断题 options 为空数组，answer 为 "true" 或 "false"。
4. 填空题 options 为空数组，题干用 ____ 表示空位，answer 为答案数组，如 ["答案1","答案2"]。
5. 每道题提供简洁解析 analysis；不要输出与题目无关的内容。
6. 严格只输出 JSON：{"questions":[{"type":"single","content":"题干","options":[{"key":"A","text":"选项"}],"answer":"A","analysis":"解析","difficulty":1,"tags":["标签"]}]}`;

  const response = await callAI(config, withInlineAnswerRules(config.extractPrompt), [{ type: "text", text: prompt }], {
    maxTokens: 4096,
  });
  const drafts: ImportDraft[] = [];
  const warnings: string[] = [];
  collectQuestions(response, drafts, warnings);
  return { drafts: drafts.slice(0, options.count), warnings };
}

export const UNSUPPORTED_ANALYSIS_KEYWORDS = [
  "未包含",
  "无法依据",
  "仅提供",
  "仅给出",
  "仅包含",
  "缺乏足够",
  "未找到",
  "找不到",
  "无法确定",
  "资料不足",
  "知识库中未",
  "没有足够",
];

/** 判断解析是否为“资料不足/未找到依据”等无效内容，避免写入伪解析。 */
export function isUnsupportedAnalysis(text: string): boolean {
  const compact = text.replace(/\s/g, "");
  if (!compact || compact.length < 6) return true;
  if (UNSUPPORTED_ANALYSIS_KEYWORDS.some((keyword) => compact.includes(keyword))) return true;
  const patterns = [/无法判断/, /无法从/, /无法回答/, /资料中(未|没有)/, /未提供(足够|相关)/, /未提及/, /抱歉/];
  return patterns.some((pattern) => pattern.test(compact));
}

export interface KnowledgeChunkInput {
  content: string;
  documentId?: string;
  documentName?: string;
  position?: number;
}

export interface RelevantChunks {
  context: string;
  /** 最佳分块命中的两字词组数量 */
  score: number;
  /** 最佳命中数占题干词组总数的比例 */
  ratio: number;
  /** 实际提供给 AI 的资料出处 */
  sources: AnalysisSource[];
}

/** 依据题干关键词从知识库分块中挑选最相关的若干片段。 */
export function selectRelevantChunks(
  questionText: string,
  chunks: KnowledgeChunkInput[],
  limit = 3,
  maxLength = 6000
): RelevantChunks {
  const normalize = (value: string) => value.replace(/\s/g, "").toLowerCase();
  const target = normalize(questionText);
  const targetGrams = new Set<string>();
  for (let i = 0; i < target.length - 1; i++) targetGrams.add(target.slice(i, i + 2));

  const scored = chunks.map((chunk, index) => {
    const content = normalize(chunk.content);
    let score = 0;
    for (const gram of targetGrams) {
      if (content.includes(gram)) score++;
    }
    return { chunk, index, score };
  });
  scored.sort((a, b) => b.score - a.score);

  const selected = scored.slice(0, Math.max(1, limit)).sort((a, b) => a.index - b.index);
  const sources: AnalysisSource[] = [];
  let total = "";
  for (const item of selected) {
    if (total.length + item.chunk.content.length > maxLength) {
      total += item.chunk.content.slice(0, Math.max(0, maxLength - total.length));
      break;
    }
    const label = item.chunk.documentId
      ? `[资料 ${sources.length + 1}]《${item.chunk.documentName || "知识文档"}》第 ${(item.chunk.position || 0) + 1} 段`
      : `[资料 ${sources.length + 1}]`;
    total += `${total ? "\n---\n" : ""}${label}\n${item.chunk.content}`;
    if (item.chunk.documentId) {
      sources.push({
        documentId: item.chunk.documentId,
        title: item.chunk.documentName || "知识文档",
        position: (item.chunk.position || 0) + 1,
      });
    }
  }
  const score = scored[0]?.score ?? 0;
  return {
    context: total,
    score,
    ratio: targetGrams.size > 0 ? score / targetGrams.size : 0,
    sources,
  };
}

/** 检索结果是否足够相关；不相关时不应调用 AI，直接留空解析。 */
export function isContextRelevant(result: Pick<RelevantChunks, "score" | "ratio">): boolean {
  return result.score >= 4 && result.ratio >= 0.12;
}
