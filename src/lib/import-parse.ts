import type { ImportDraft, Option } from "./types";
import { normalizeJudge, normalizeOptions, normalizeType } from "./question";
import { TYPE_LABELS } from "./constants";

const HEADER_ALIASES: Record<string, string[]> = {
  type: ["题型", "类型", "type", "questiontype"],
  content: ["题干", "题目", "题目内容", "content", "question", "title"],
  answer: ["答案", "正确答案", "answer", "correctanswer"],
  analysis: ["解析", "答案解析", "analysis", "explanation"],
  difficulty: ["难度", "difficulty", "level"],
  tags: ["标签", "知识点", "tags", "tag", "keywords"],
  a: ["选项a", "a", "optiona"],
  b: ["选项b", "b", "optionb"],
  c: ["选项c", "c", "optionc"],
  d: ["选项d", "d", "optiond"],
  e: ["选项e", "e", "optione"],
  f: ["选项f", "f", "optionf"],
};

function normalizeHeader(value: string): string {
  return value.replace(/\s/g, "").replace(/[：:]/g, "").toLowerCase();
}

function pickField(row: Record<string, string>, field: string): string {
  const aliases = HEADER_ALIASES[field] || [];
  for (const [key, value] of Object.entries(row)) {
    if (aliases.includes(normalizeHeader(key))) return String(value ?? "").trim();
  }
  return "";
}

function parseDifficulty(value: string): number {
  const text = value.trim();
  if (text === "简单" || text === "易" || text === "1") return 1;
  if (text === "中等" || text === "中" || text === "2") return 2;
  if (text === "困难" || text === "难" || text === "3") return 3;
  const numeric = Number(text);
  if (numeric >= 1 && numeric <= 3) return Math.round(numeric);
  return 1;
}

function splitTags(value: string): string[] {
  return value
    .split(/[,，、;；|]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 10);
}

function answerKeys(value: string): string[] {
  const text = value.trim();
  if (!text) return [];
  if (/^[A-Ha-h]{2,}$/.test(text)) return text.toUpperCase().split("");
  return text
    .split(/[,，、\s\/]+/)
    .map((item) => item.match(/[A-Ha-h]/)?.[0]?.toUpperCase() || "")
    .filter(Boolean);
}

const INLINE_BRACKET = /[（(【\[]\s*([^（）()【】\[\]]{1,60}?)\s*[）)】\]]/g;

function inlineAnswerKeys(value: string, options: Option[]): string[] {
  const text = value.trim();
  if (!text) return [];
  let keys: string[] = [];
  if (/^[A-Ha-h](?:\s*[,，、/]\s*[A-Ha-h])*$/.test(text)) {
    keys = text.toUpperCase().match(/[A-H]/g) || [];
  } else if (/^[A-Ha-h]{2,}$/.test(text)) {
    keys = text.toUpperCase().split("");
  } else {
    const target = text.replace(/\s+/g, "").toLowerCase();
    const hit = options.find(
      (option) => option.text.replace(/\s+/g, "").toLowerCase() === target
    );
    if (hit) keys = [hit.key.toUpperCase()];
  }
  const unique = [...new Set(keys)];
  const validKeys = new Set(options.map((option) => option.key.toUpperCase()));
  return unique.length > 0 && unique.every((key) => validKeys.has(key)) ? unique : [];
}

/** 移除选择题题干中已经写在括号里的答案，并统一空位样式为（ ）。 */
export function normalizeChoiceContent(
  content: string,
  options: Option[],
  answerKeys: string[]
): string {
  const allowed = new Set(answerKeys.map((key) => key.toUpperCase()));
  const cleaned = content.replace(INLINE_BRACKET, (match, inner: string) => {
    const keys = inlineAnswerKeys(inner, options);
    return keys.length > 0 && keys.every((key) => allowed.has(key)) ? "（ ）" : match;
  });
  return cleaned.replace(/[（(]\s*[）)]/g, "（ ）").replace(/_{2,}/g, "（ ）");
}

/** 移除判断题题干中已经写出的答案标记，并统一空位样式。 */
export function normalizeJudgeContent(content: string, answer: boolean): string {
  const marks = answer
    ? ["√", "✓", "对", "正确", "是", "true", "t"]
    : ["×", "✗", "错", "错误", "否", "false", "f"];
  const cleaned = content.replace(INLINE_BRACKET, (match, inner: string) =>
    marks.includes(inner.trim().toLowerCase()) ? "（ ）" : match
  );
  return cleaned.replace(/[（(]\s*[）)]/g, "（ ）").replace(/_{2,}/g, "（ ）");
}

export function rowToDraft(row: Record<string, string>, rowNumber?: number): ImportDraft {
  const typeRaw = pickField(row, "type");
  const type = normalizeType(typeRaw);
  const content = pickField(row, "content").replace(/^\s*\d+[.、．)）]\s*/, "").trim();
  const answerRaw = pickField(row, "answer");
  const analysis = pickField(row, "analysis");
  const difficulty = parseDifficulty(pickField(row, "difficulty"));
  const tags = splitTags(pickField(row, "tags"));

  const options: Option[] = [];
  for (const key of ["a", "b", "c", "d", "e", "f"]) {
    const text = pickField(row, key);
    if (text) options.push({ key: key.toUpperCase(), text });
  }

  const draft: ImportDraft = {
    row: rowNumber,
    type: type || "single",
    content,
    options,
    answer: "",
    analysis,
    difficulty,
    tags,
  };

  if (!type) {
    draft.error = `题型无法识别：${typeRaw || "（空）"}`;
    return draft;
  }
  if (!content) {
    draft.error = "题干为空";
    return draft;
  }

  if (type === "single" || type === "multiple") {
    if (options.length < 2) {
      draft.error = "选择题至少需要两个选项";
      return draft;
    }
    const keys = type === "single" ? answerKeys(answerRaw).slice(0, 1) : answerKeys(answerRaw);
    if (keys.length === 0) {
      draft.error = "缺少正确答案";
      return draft;
    }
    const validKeys = new Set(options.map((option) => option.key));
    const invalid = keys.filter((key) => !validKeys.has(key));
    if (invalid.length > 0) {
      draft.error = `答案 ${invalid.join("、")} 不在选项中`;
      return draft;
    }
    draft.answer = type === "single" ? keys[0] : keys;
    draft.content = normalizeChoiceContent(content, options, keys);
    return draft;
  }

  if (type === "judge") {
    const judge = normalizeJudge(answerRaw);
    if (judge === null) {
      draft.error = "判断题答案无法识别（应为 正确/错误、对/错、true/false）";
      return draft;
    }
    draft.answer = judge ? "true" : "false";
    draft.content = normalizeJudgeContent(content, judge);
    return draft;
  }

  if (type === "fill") {
    const blanks = answerRaw
      .split(/\|\|\||\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (blanks.length === 0) {
      draft.error = "填空题缺少答案";
      return draft;
    }
    draft.answer = blanks;
    return draft;
  }

  if (!answerRaw.trim()) {
    draft.error = "问答题缺少参考答案";
    return draft;
  }
  draft.answer = answerRaw.trim();
  return draft;
}

export function rowsToDrafts(rows: Record<string, string>[]): ImportDraft[] {
  return rows
    .map((row, index) => {
      const values = Object.values(row).map((value) => String(value ?? "").trim());
      if (values.every((value) => !value)) return null;
      return rowToDraft(row, index + 2);
    })
    .filter((item): item is ImportDraft => !!item);
}

export async function parseExcelFile(buffer: Buffer): Promise<ImportDraft[]> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headers: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = cell.text || "";
  });

  const rows: Record<string, string>[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    headers.forEach((header, col) => {
      if (!header) return;
      record[header] = row.getCell(col).text || "";
    });
    if (Object.values(record).some((value) => value.trim())) rows.push(record);
  });
  return rowsToDrafts(rows);
}

export async function parseCsvFile(text: string): Promise<ImportDraft[]> {
  const Papa = (await import("papaparse")).default;
  const content = text.replace(/^\uFEFF/, "");
  const result = Papa.parse<Record<string, string>>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });
  return rowsToDrafts(result.data.filter(Boolean));
}

/** 解析文本题库：以题型标记（=== 单选题 === / 【多选题】）分题。 */
export function parseTxtContent(text: string): ImportDraft[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const typeLineRegex =
    /^[\s=【\[]*(单选题?|多选题?|判断题?|填空题?|问答题?|简答题?)[\s】\]=]*$/;
  const separatorRegex = /^\s*(?:-{3,}|={3,})\s*$/;

  interface Block {
    type: string;
    lines: string[];
  }
  const blocks: Block[] = [];
  let current: Block | null = null;

  const flush = () => {
    if (current && (current.lines.some((line) => line.trim()) || current.type)) blocks.push(current);
    current = null;
  };

  for (const line of lines) {
    const typeMatch = line.trim().match(typeLineRegex);
    if (typeMatch) {
      flush();
      current = { type: typeMatch[1], lines: [] };
      continue;
    }
    if (separatorRegex.test(line)) {
      flush();
      continue;
    }
    if (!current) current = { type: "", lines: [] };
    current.lines.push(line);
  }
  flush();

  return blocks
    .map((block, index) => {
      let typeRaw = block.type;
      const questionLines: string[] = [];
      const options: Option[] = [];
      let answer = "";
      let analysis = "";
      let difficulty = 1;
      let tags: string[] = [];

      for (const rawLine of block.lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (!typeRaw) {
          const tagMatch = line.match(/^[【\[](.+?)[】\]]\s*$/);
          if (tagMatch && normalizeType(tagMatch[1])) {
            typeRaw = tagMatch[1];
            continue;
          }
        }
        if (/^答案\s*[:：]/.test(line) || /^正确答案\s*[:：]/.test(line) || /^参考答案\s*[:：]/.test(line)) {
          answer = line.replace(/^(答案|正确答案|参考答案)\s*[:：]\s*/, "");
          continue;
        }
        if (/^(解析|答案解析)\s*[:：]/.test(line)) {
          analysis = line.replace(/^(解析|答案解析)\s*[:：]\s*/, "");
          continue;
        }
        if (/^难度\s*[:：]/.test(line)) {
          difficulty = parseDifficulty(line.replace(/^难度\s*[:：]\s*/, ""));
          continue;
        }
        if (/^(标签|知识点)\s*[:：]/.test(line)) {
          tags = splitTags(line.replace(/^(标签|知识点)\s*[:：]\s*/, ""));
          continue;
        }
        const optionMatch = line.match(/^([A-Ha-h])\s*[.、．:：)）]\s*(.+)$/);
        if (optionMatch) {
          options.push({ key: optionMatch[1].toUpperCase(), text: optionMatch[2].trim() });
          continue;
        }
        questionLines.push(line);
      }

      const type = normalizeType(typeRaw);
      const draft: ImportDraft = {
        row: index + 1,
        type: type || "single",
        content: questionLines.join("\n").replace(/^\s*\d+[.、．)）]\s*/, "").trim(),
        options,
        answer: "",
        analysis,
        difficulty,
        tags,
      };

      if (!type) {
        draft.error = "未识别到题型标记（如 === 单选题 ===）";
        return draft;
      }
      if (!draft.content) {
        draft.error = "题干为空";
        return draft;
      }

      if (type === "single" || type === "multiple") {
        if (options.length < 2) {
          draft.error = "选择题至少需要两个选项";
          return draft;
        }
        const keys = answerKeys(answer);
        if (keys.length === 0) {
          draft.error = "缺少正确答案";
          return draft;
        }
        const validKeys = new Set(options.map((option) => option.key));
        if (keys.some((key) => !validKeys.has(key))) {
          draft.error = "答案不在选项中";
          return draft;
        }
        draft.answer = type === "single" ? keys[0] : keys;
        draft.content = normalizeChoiceContent(draft.content, options, keys);
        return draft;
      }
      if (type === "judge") {
        const judge = normalizeJudge(answer);
        if (judge === null) {
          draft.error = "判断题答案无法识别";
          return draft;
        }
        draft.answer = judge ? "true" : "false";
        draft.content = normalizeJudgeContent(draft.content, judge);
        return draft;
      }
      if (type === "fill") {
        const blanks = answer
          .split(/\|\|\||\n/)
          .map((item) => item.trim())
          .filter(Boolean);
        if (blanks.length === 0) {
          draft.error = "填空题缺少答案";
          return draft;
        }
        draft.answer = blanks;
        return draft;
      }
      if (!answer.trim()) {
        draft.error = "问答题缺少参考答案";
        return draft;
      }
      draft.answer = answer.trim();
      return draft;
    })
    .filter((draft) => draft.content || draft.error);
}

export async function parseImportFile(buffer: Buffer, filename: string): Promise<ImportDraft[]> {
  const ext = (filename.split(".").pop() || "").toLowerCase();
  if (ext === "xlsx") return parseExcelFile(buffer);
  if (ext === "csv") return parseCsvFile(buffer.toString("utf8"));
  if (["txt", "md"].includes(ext)) return parseTxtContent(buffer.toString("utf8"));
  if (ext === "xls") throw new Error("暂不支持 .xls，请另存为 .xlsx");
  throw new Error("仅支持 .xlsx / .csv / .txt 题库文件");
}

function normalizeAIOptions(raw: unknown): Option[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return normalizeOptions(raw);
  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([key, text]) => ({
      key: key.trim().toUpperCase(),
      text: String(text ?? "").trim(),
    }));
  }
  return [];
}

/** 将 AI 返回的题目对象标准化为导入草稿。 */
export function normalizeAIDraft(raw: Record<string, unknown>): ImportDraft | null {
  const type = normalizeType(String(raw.type ?? ""));
  let content = String(raw.content ?? raw.question ?? raw.title ?? "").trim();
  if (!type || !content) return null;

  const options = normalizeAIOptions(raw.options);
  let answer: unknown = raw.answer ?? raw.correctAnswer ?? "";
  const analysis = String(raw.analysis ?? raw.explanation ?? "").trim();
  const difficulty = parseDifficulty(String(raw.difficulty ?? "1"));
  const tagsRaw = raw.tags ?? raw.keywords ?? [];
  const tags = Array.isArray(tagsRaw)
    ? tagsRaw.map((item) => String(item).trim()).filter(Boolean).slice(0, 10)
    : splitTags(String(tagsRaw));

  if (type === "single") {
    const keys = answerKeys(Array.isArray(answer) ? answer.join(",") : String(answer));
    if (keys.length === 0 || options.length < 2) return null;
    if (!options.some((option) => option.key === keys[0])) return null;
    answer = keys[0];
    content = normalizeChoiceContent(content, options, keys);
  } else if (type === "multiple") {
    const keys = answerKeys(Array.isArray(answer) ? answer.join(",") : String(answer));
    if (keys.length === 0 || options.length < 2) return null;
    if (keys.some((key) => !options.some((option) => option.key === key))) return null;
    answer = keys;
    content = normalizeChoiceContent(content, options, keys);
  } else if (type === "judge") {
    const judge = normalizeJudge(answer);
    if (judge === null) return null;
    answer = judge ? "true" : "false";
    content = normalizeJudgeContent(content, judge);
  } else if (type === "fill") {
    const blanks = Array.isArray(answer)
      ? answer.map((item) => String(item).trim()).filter(Boolean)
      : String(answer)
          .split(/\|\|\||\n/)
          .map((item) => item.trim())
          .filter(Boolean);
    if (blanks.length === 0) return null;
    answer = blanks;
  } else {
    const text = Array.isArray(answer) ? answer.join("\n") : String(answer ?? "").trim();
    if (!text) return null;
    answer = text;
  }

  return {
    type,
    content,
    options,
    answer,
    analysis,
    difficulty,
    tags,
  };
}

export async function buildTemplateXlsx(): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("题目导入模板");
  const headers = [
    "题型",
    "题干",
    "选项A",
    "选项B",
    "选项C",
    "选项D",
    "选项E",
    "选项F",
    "答案",
    "解析",
    "难度",
    "标签",
  ];
  sheet.addRow(headers);
  sheet.addRow([
    "单选题",
    "以下哪一项是公司信息安全的第一责任人？",
    "全体员工",
    "信息部门负责人",
    "公司主要负责人",
    "行政人员",
    "",
    "",
    "C",
    "公司主要负责人对信息安全负全面领导责任。",
    "1",
    "信息安全,管理制度",
  ]);
  sheet.addRow([
    "多选题",
    "以下哪些属于强密码的基本要求？",
    "长度不少于8位",
    "包含大小写字母",
    "包含数字或特殊字符",
    "使用生日作为密码",
    "",
    "",
    "A,B,C",
    "强密码应具备足够长度与字符复杂度，不应使用生日等易猜测信息。",
    "2",
    "账号安全",
  ]);
  sheet.addRow(["判断题", "员工可以将公司内部资料上传到个人网盘长期保存。", "", "", "", "", "", "", "错误", "内部资料不得上传至未经批准的外部存储。", "1", "保密"]);
  sheet.addRow(["填空题", "公司的信息安全方针是____、____。", "", "", "", "", "", "", "安全第一|||预防为主", "填空题多个空使用 ||| 分隔；同一个空的多个可接受答案用 | 分隔。", "2", "制度"]);
  sheet.addRow(["问答题", "请简述发现信息安全事件后的处置流程。", "", "", "", "", "", "", "立即报告、保护现场、配合调查、总结整改。", "按要点作答。", "3", "应急"]);
  sheet.getRow(1).font = { bold: true };
  sheet.columns = [
    { width: 10 },
    { width: 46 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 36 },
    { width: 8 },
    { width: 16 },
  ];

  const help = workbook.addWorksheet("填写说明");
  help.addRows([
    ["字段", "说明"],
    ["题型", "单选题 / 多选题 / 判断题 / 填空题 / 问答题（也可填 single/multiple/judge/fill/qa）"],
    ["题干", "必填，选择题选项不要写进题干"],
    ["选项A-F", "选择题填写；判断题、填空题、问答题留空"],
    ["答案", "单选填 A；多选填 A,B,C 或 ABC；判断填 正确/错误；填空多空用 ||| 分隔；问答填参考答案"],
    ["解析", "可选，支持多行文本"],
    ["难度", "1 简单 / 2 中等 / 3 困难"],
    ["标签", "可选，用逗号分隔"],
  ]);
  help.getRow(1).font = { bold: true };
  help.columns = [{ width: 16 }, { width: 100 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function buildTemplateCsv(): string {
  const rows = [
    ["题型", "题干", "选项A", "选项B", "选项C", "选项D", "选项E", "选项F", "答案", "解析", "难度", "标签"],
    [
      "单选题",
      "以下哪一项是公司信息安全的第一责任人？",
      "全体员工",
      "信息部门负责人",
      "公司主要负责人",
      "行政人员",
      "",
      "",
      "C",
      "公司主要负责人对信息安全负全面领导责任。",
      "1",
      "信息安全",
    ],
    [
      "多选题",
      "以下哪些属于强密码的基本要求？",
      "长度不少于8位",
      "包含大小写字母",
      "包含数字或特殊字符",
      "使用生日作为密码",
      "",
      "",
      "A,B,C",
      "强密码应具备足够长度与字符复杂度。",
      "2",
      "账号安全",
    ],
    ["判断题", "员工可以将公司内部资料上传到个人网盘长期保存。", "", "", "", "", "", "", "错误", "内部资料不得上传至外部存储。", "1", "保密"],
    ["填空题", "公司的信息安全方针是____、____。", "", "", "", "", "", "", "安全第一|||预防为主", "多个空使用 ||| 分隔。", "2", "制度"],
    ["问答题", "请简述发现信息安全事件后的处置流程。", "", "", "", "", "", "", "立即报告、保护现场、配合调查、总结整改。", "", "3", "应急"],
  ];
  const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return "\uFEFF" + rows.map((row) => row.map(escape).join(",")).join("\r\n");
}

export function buildTemplateTxt(): string {
  const samples: Record<string, string[]> = {
    单选题: [
      "=== 单选题 ===",
      "以下哪一项是公司信息安全的第一责任人？",
      "A. 全体员工",
      "B. 信息部门负责人",
      "C. 公司主要负责人",
      "D. 行政人员",
      "答案：C",
      "解析：公司主要负责人对信息安全负全面领导责任。",
      "难度：1",
      "标签：信息安全,管理制度",
      "---",
    ],
    多选题: [
      "=== 多选题 ===",
      "以下哪些属于强密码的基本要求？",
      "A. 长度不少于8位",
      "B. 包含大小写字母",
      "C. 包含数字或特殊字符",
      "D. 使用生日作为密码",
      "答案：A,B,C",
      "解析：强密码应具备足够长度与字符复杂度。",
      "---",
    ],
    判断题: [
      "=== 判断题 ===",
      "员工可以将公司内部资料上传到个人网盘长期保存。",
      "答案：错误",
      "解析：内部资料不得上传至未经批准的外部存储。",
      "---",
    ],
    填空题: [
      "=== 填空题 ===",
      "公司的信息安全方针是____、____。",
      "答案：安全第一|||预防为主",
      "解析：多个空使用 ||| 分隔；同一个空的多个可接受答案用 | 分隔。",
      "---",
    ],
    问答题: [
      "=== 问答题 ===",
      "请简述发现信息安全事件后的处置流程。",
      "答案：立即报告、保护现场、配合调查、总结整改。",
      "---",
    ],
  };
  return Object.entries(samples)
    .map(([, lines]) => lines.join("\n"))
    .join("\n\n");
}

export function typeDisplayName(type: string): string {
  return TYPE_LABELS[type as keyof typeof TYPE_LABELS] || type;
}
