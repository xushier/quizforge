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
