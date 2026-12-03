import { isImageFile } from "./storage";

export interface ExtractedFile {
  text: string;
  isImage: boolean;
  imageMime?: string;
  imageBase64?: string;
}

function stripBom(text: string) {
  return text.replace(/^\uFEFF/, "");
}

/** 从常见文档中提取纯文本；图片返回 base64 供 AI 视觉识别。 */
export async function extractTextFromFile(
  buffer: Buffer,
  filename: string,
  mimeType = ""
): Promise<ExtractedFile> {
  const ext = (filename.split(".").pop() || "").toLowerCase();

  if (isImageFile(filename, mimeType)) {
    return {
      text: "",
      isImage: true,
      imageMime: mimeType || `image/${ext === "jpg" ? "jpeg" : ext}`,
      imageBase64: buffer.toString("base64"),
    };
  }

  if (["txt", "md", "csv", "tsv", "json"].includes(ext) || mimeType.startsWith("text/")) {
    return { text: stripBom(buffer.toString("utf8")), isImage: false };
  }

  if (ext === "pdf" || mimeType === "application/pdf") {
    const pdfParse = (await import("pdf-parse")).default as unknown as (data: Buffer) => Promise<{ text: string }>;
    const result = await pdfParse(buffer);
    return { text: result.text || "", isImage: false };
  }

  if (ext === "docx" || mimeType.includes("wordprocessingml")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value || "", isImage: false };
  }

  if (ext === "xlsx" || mimeType.includes("spreadsheetml")) {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const lines: string[] = [];
    workbook.eachSheet((sheet) => {
      lines.push(`# ${sheet.name}`);
      sheet.eachRow((row) => {
        const values: string[] = [];
        row.eachCell({ includeEmpty: true }, (cell) => {
          values.push(cell.text || "");
        });
        if (values.some((item) => item.trim())) lines.push(values.join("\t"));
      });
    });
    return { text: lines.join("\n"), isImage: false };
  }

  if (ext === "doc" || ext === "xls") {
    throw new Error("暂不支持旧版 .doc/.xls 格式，请另存为 .docx/.xlsx 后再上传");
  }

  throw new Error(`不支持的文件格式：.${ext || "未知"}`);
}

/** 按长度分块，尽量在换行处截断。 */
export function splitText(text: string, chunkSize = 8000, overlap = 200): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const lastBreak = clean.lastIndexOf("\n", end);
      if (lastBreak > start + chunkSize * 0.6) end = lastBreak;
    }
    chunks.push(clean.slice(start, end));
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

const TYPE_WORDS = "单项选择|多项选择|单选题|多选题|单选|多选|选择|判断|填空|简答|问答|案例|论述";

const QUESTION_START_PATTERN = new RegExp(
  `^\\s*(?:\\d{1,4}\\s*[.、．)）]|[（(]\\s*\\d{1,4}\\s*[)）]` +
    `|[一二三四五六七八九十]+\\s*[、.．]\\s*(?:${TYPE_WORDS})` +
    `|[（(]\\s*[一二三四五六七八九十]+\\s*[)）]\\s*(?:${TYPE_WORDS}))`
);

const SECTION_HEADER_PATTERN = new RegExp(
  `^\\s*(?:[一二三四五六七八九十]+\\s*[、.．]|[（(]\\s*[一二三四五六七八九十]+\\s*[)）])\\s*(?:${TYPE_WORDS})`
);

function isOptionParagraph(paragraph: string) {
  const lines = paragraph.split("\n").filter((line) => line.trim());
  return lines.length > 0 && lines.every((line) => /^\s*[A-Za-z][、.．)）]/.test(line));
}

function sectionKind(header: string): "choice" | "qa" | "judge" | "fill" | "unknown" {
  if (/单选|多选|选择/.test(header)) return "choice";
  if (/简答|问答|名词|论述|案例/.test(header)) return "qa";
  if (/判断/.test(header)) return "judge";
  if (/填空/.test(header)) return "fill";
  return "unknown";
}

/** 以空行分段，并把“题干+选项”“问题+答案”合并为完整的题目单元。 */
function paragraphSegments(lines: string[]): string[] {
  const paragraphs: string[] = [];
  let buffer: string[] = [];
  for (const line of lines) {
    if (!line.trim()) {
      if (buffer.length > 0) {
        paragraphs.push(buffer.join("\n"));
        buffer = [];
      }
    } else {
      buffer.push(line);
    }
  }
  if (buffer.length > 0) paragraphs.push(buffer.join("\n"));

  const segments: string[] = [];
  let currentKind: ReturnType<typeof sectionKind> = "unknown";
  let pending: string[] = [];
  let qaQuestion = "";

  function flushPending() {
    if (pending.length > 0) {
      segments.push(pending.join("\n\n"));
      pending = [];
    }
  }

  for (const paragraph of paragraphs) {
    const firstLine = paragraph.split("\n")[0];
    if (SECTION_HEADER_PATTERN.test(firstLine)) {
      flushPending();
      if (qaQuestion) {
        segments.push(qaQuestion);
        qaQuestion = "";
      }
      currentKind = sectionKind(firstLine);
      segments.push(firstLine.trim());
      continue;
    }

    if (currentKind === "choice") {
      if (isOptionParagraph(paragraph)) {
        pending.push(paragraph);
      } else {
        flushPending();
        pending = [paragraph];
      }
    } else if (currentKind === "qa") {
      if (!qaQuestion) {
        qaQuestion = paragraph;
      } else {
        segments.push(`${qaQuestion}\n\n${paragraph}`);
        qaQuestion = "";
      }
    } else {
      segments.push(paragraph);
    }
  }
  flushPending();
  if (qaQuestion) segments.push(qaQuestion);
  return segments;
}

/** 按题号起始行分段，适用于题目有明确编号的文档。 */
function numberedSegments(lines: string[]): string[] {
  const segments: string[] = [];
  let buffer: string[] = [];
  for (const line of lines) {
    if (QUESTION_START_PATTERN.test(line)) {
      if (buffer.length > 0) segments.push(buffer.join("\n"));
      buffer = [line];
    } else {
      buffer.push(line);
    }
  }
  if (buffer.length > 0) segments.push(buffer.join("\n"));
  return segments;
}

function packSegments(segments: string[], chunkSize: number): string[] {
  const chunks: string[] = [];
  let current = "";
  let currentSection = "";
  for (const segment of segments) {
    const isSection = SECTION_HEADER_PATTERN.test(segment);
    if (isSection) currentSection = segment.split("\n")[0].trim();

    if (segment.length > chunkSize) {
      // 超长单题：退化为按长度切分
      if (current) {
        chunks.push(current);
        current = "";
      }
      const parts = splitText(segment, chunkSize, 100);
      for (let index = 0; index < parts.length - 1; index++) chunks.push(parts[index]);
      current = parts[parts.length - 1] || "";
      continue;
    }

    if (current && current.length + segment.length + 1 > chunkSize) {
      chunks.push(current);
      // 新分块开头补上当前题型标题，便于 AI 判断题型
      current =
        currentSection && !isSection && currentSection.length + segment.length + 1 <= chunkSize
          ? `${currentSection}\n${segment}`
          : segment;
    } else {
      current = current ? `${current}\n${segment}` : segment;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** 按题目边界分块，避免把一道题截断到两次 AI 请求中。 */
export function splitQuestionBlocks(text: string, chunkSize = 1800): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const lines = clean.split("\n");
  const nonBlank = lines.filter((line) => line.trim()).length;
  const blank = lines.length - nonBlank;
  // 空行较多的文档以空行分段，能兼容无题号的题库
  const segments =
    blank >= 8 && blank / Math.max(1, nonBlank) >= 0.2
      ? paragraphSegments(lines)
      : numberedSegments(lines);
  if (segments.length <= 1) return splitText(clean, chunkSize, 100);
  return packSegments(segments, chunkSize);
}
