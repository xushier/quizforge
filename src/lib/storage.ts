import { mkdir, writeFile, readFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads");

const MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  txt: "text/plain",
  md: "text/markdown",
};

export function getMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  return MIME_MAP[ext] || "application/octet-stream";
}

export function isImageFile(filename: string, mimeType = ""): boolean {
  if (mimeType.startsWith("image/")) return true;
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  return ["png", "jpg", "jpeg", "gif", "webp"].includes(ext);
}

export async function ensureUploadDir() {
  await mkdir(UPLOAD_DIR, { recursive: true });
}

export async function saveUpload(buffer: Buffer, originalName: string, prefix = "file") {
  await ensureUploadDir();
  const ext = originalName.includes(".") ? originalName.split(".").pop()!.toLowerCase() : "bin";
  const safeExt = /^[a-z0-9]{1,10}$/.test(ext) ? ext : "bin";
  const filename = `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}.${safeExt}`;
  await writeFile(path.join(UPLOAD_DIR, filename), buffer);
  return {
    filename,
    url: `/api/files/${filename}`,
    size: buffer.length,
    mimeType: getMimeType(originalName),
  };
}

export async function readUpload(filename: string): Promise<Buffer | null> {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
  try {
    return await readFile(path.join(UPLOAD_DIR, filename));
  } catch {
    return null;
  }
}
