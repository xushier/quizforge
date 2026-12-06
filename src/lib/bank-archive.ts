import JSZip from "jszip";
import { prisma } from "./db";
import { readUpload, saveUpload } from "./storage";
import { questionFingerprint } from "./fingerprint";
import { validateQuestionInput } from "./question";

const FORMAT = "quizforge-bank";
const VERSION = 1;

interface ArchiveQuestion {
  type: string;
  content: string;
  options: unknown;
  answer: unknown;
  analysis: string;
  difficulty: number;
  tags: string[];
  status: string;
}

interface ArchiveDocument {
  name: string;
  mimeType: string;
  size: number;
  textContent: string;
  status: string;
  chunks: Array<{ position: number; content: string }>;
  file?: string;
}

interface ArchiveFile {
  format: string;
  version: number;
  exportedAt: string;
  bank: { name: string; description: string; color: string };
  questions: ArchiveQuestion[];
  documents: ArchiveDocument[];
}

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
}

export async function buildBankArchive(bankId: string) {
  const bank = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: {
      questions: { orderBy: { createdAt: "asc" } },
      documents: {
        include: { chunks: { orderBy: { position: "asc" } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!bank) return null;

  const zip = new JSZip();
  const archive: ArchiveFile = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    bank: { name: bank.name, description: bank.description, color: bank.color },
    questions: bank.questions.map((question) => ({
      type: question.type,
      content: question.content,
      options: parseJson(question.options, []),
      answer: parseJson(question.answer, ""),
      analysis: question.analysis,
      difficulty: question.difficulty,
      tags: parseJson<string[]>(question.tags, []),
      status: question.status,
    })),
    documents: [],
  };

  for (let index = 0; index < bank.documents.length; index++) {
    const document = bank.documents[index];
    const item: ArchiveDocument = {
      name: document.name,
      mimeType: document.mimeType,
      size: document.size,
      textContent: document.textContent,
      status: document.status,
      chunks: document.chunks.map((chunk) => ({ position: chunk.position, content: chunk.content })),
    };
    if (document.path) {
      const buffer = await readUpload(document.path);
      if (buffer) {
        const ext = document.name.includes(".") ? document.name.split(".").pop()!.toLowerCase() : "bin";
        const filePath = `documents/${index + 1}-${safeFileName(document.name.replace(/\.[^.]+$/, ""))}.${ext}`;
        zip.file(filePath, buffer);
        item.file = filePath;
      }
    }
    archive.documents.push(item);
  }

  zip.file("bank.json", JSON.stringify(archive, null, 2));
  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return {
    buffer,
    filename: `${safeFileName(bank.name) || "bank"}-${new Date().toISOString().slice(0, 10)}.zip`,
  };
}

export interface ArchiveImportResult {
  bankId: string;
  bankName: string;
  created: number;
  duplicated: number;
  invalid: number;
  documents: number;
  skippedFiles: number;
}

async function readArchiveData(buffer: Buffer, fileName: string): Promise<{
  archive: ArchiveFile;
  files: Map<string, Buffer>;
}> {
  const isZip =
    buffer.length > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  if (!isZip && !fileName.toLowerCase().endsWith(".json")) {
    // 兼容通过浏览器上传时以 .zip 命名但实际为 JSON 的情况
    if (buffer.length > 0 && buffer[0] === 0x7b) {
      const archive = JSON.parse(buffer.toString("utf8")) as ArchiveFile;
      return { archive, files: new Map() };
    }
    throw new Error("请选择由本系统导出的 .zip 或 .json 题库归档");
  }

  if (!isZip) {
    const archive = JSON.parse(buffer.toString("utf8")) as ArchiveFile;
    return { archive, files: new Map() };
  }

  const zip = await JSZip.loadAsync(buffer);
  const metaFile = zip.file("bank.json");
  if (!metaFile) throw new Error("归档中缺少 bank.json，可能不是有效的题库归档");
  const archive = JSON.parse(await metaFile.async("string")) as ArchiveFile;
  const files = new Map<string, Buffer>();
  const entries = Object.values(zip.files).filter((entry) => !entry.dir && entry.name.startsWith("documents/"));
  for (const entry of entries) {
    if (entry.name.includes("..")) continue;
    files.set(entry.name, await entry.async("nodebuffer"));
  }
  return { archive, files };
}

export async function importBankArchive(
  buffer: Buffer,
  fileName: string,
  options: { userId: string; nameOverride?: string }
): Promise<ArchiveImportResult> {
  const { archive, files } = await readArchiveData(buffer, fileName);
  if (!archive || archive.format !== FORMAT || !archive.bank || !Array.isArray(archive.questions)) {
    throw new Error("归档格式不正确或版本不兼容");
  }

  let name = (options.nameOverride || archive.bank.name || "导入题库").trim().slice(0, 60);
  if (!name) name = "导入题库";
  const exists = await prisma.questionBank.findFirst({ where: { name } });
  if (exists) name = `${name}（导入）`.slice(0, 60);

  const bank = await prisma.questionBank.create({
    data: {
      name,
      description: String(archive.bank.description || "").slice(0, 500),
      color: archive.bank.color || "blue",
      createdById: options.userId,
    },
  });

  const seen = new Set<string>();
  let created = 0;
  let duplicated = 0;
  let invalid = 0;

  for (const item of archive.questions.slice(0, 5000)) {
    const validated = validateQuestionInput(item.type, item.content, item.options, item.answer);
    if (validated.error || !validated.type || !validated.options || !validated.answer) {
      invalid++;
      continue;
    }
    const fingerprint = questionFingerprint(validated.type, validated.content!, validated.options);
    if (seen.has(fingerprint)) {
      duplicated++;
      continue;
    }
    seen.add(fingerprint);
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: validated.type,
        content: validated.content!.slice(0, 4000),
        options: JSON.stringify(validated.options),
        answer: validated.answer,
        analysis: String(item.analysis || "").slice(0, 4000),
        difficulty: Math.min(3, Math.max(1, Number(item.difficulty) || 1)),
        tags: JSON.stringify(Array.isArray(item.tags) ? item.tags.slice(0, 10) : []),
        status: item.status === "disabled" ? "disabled" : "active",
        fingerprint,
      },
    });
    created++;
  }

  let documentCount = 0;
  let skippedFiles = 0;
  for (const item of archive.documents.slice(0, 200)) {
    if (!item || typeof item.name !== "string") continue;
    let path: string | null = null;
    const fileBuffer = item.file ? files.get(item.file) : undefined;
    if (fileBuffer) {
      const stored = await saveUpload(fileBuffer, item.name || "document", "doc");
      path = stored.filename;
      documentCount++;
    } else if (item.file) {
      skippedFiles++;
    }
    const chunks = Array.isArray(item.chunks)
      ? item.chunks
          .slice(0, 5000)
          .map((chunk, index) => ({
            position: Number.isFinite(chunk.position) ? Number(chunk.position) : index,
            content: String(chunk.content || ""),
          }))
          .filter((chunk) => chunk.content)
      : [];
    await prisma.knowledgeDocument.create({
      data: {
        bankId: bank.id,
        name: String(item.name).slice(0, 200),
        mimeType: String(item.mimeType || ""),
        path,
        size: Number(item.size) || 0,
        textContent: String(item.textContent || "").slice(0, 1_000_000),
        status: item.status === "failed" ? "failed" : "ready",
        chunks: { create: chunks },
      },
    });
  }

  return {
    bankId: bank.id,
    bankName: name,
    created,
    duplicated,
    invalid,
    documents: documentCount,
    skippedFiles,
  };
}
