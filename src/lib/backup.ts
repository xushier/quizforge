import { spawn } from "child_process";
import { cp, copyFile, mkdir, mkdtemp, open, rename, rm, stat, unlink } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { UPLOAD_DIR } from "./storage";
import { applySqlitePragmas, prisma } from "./db";

export const BACKUP_DB_NAME = "quizforge.db";

/** 解析 DATABASE_URL 对应的 SQLite 文件路径（相对路径按 prisma 目录解析）。 */
export function databaseFilePath() {
  const raw = (process.env.DATABASE_URL || "file:./data/quizforge.db").replace(/^file:/, "");
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), "prisma", raw);
}

function run(command: string, args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${command} 执行失败（${code}）：${stderr.slice(0, 300)}`));
    });
  });
}

async function pathExists(target: string) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

/** 生成包含数据库快照与上传文件的 tar.gz 备份。 */
export async function createBackupArchive(): Promise<{ archivePath: string; tempDir: string; fileName: string }> {
  const tempDir = await mkdtemp(path.join(tmpdir(), "qf-backup-"));
  const snapshot = path.join(tempDir, BACKUP_DB_NAME);
  const escaped = snapshot.replace(/'/g, "''");
  await prisma.$executeRawUnsafe(`VACUUM INTO '${escaped}'`);

  const uploadsInTemp = path.join(tempDir, "uploads");
  if (await pathExists(UPLOAD_DIR)) {
    await cp(UPLOAD_DIR, uploadsInTemp, { recursive: true });
  }

  const archivePath = path.join(tempDir, "backup.tar.gz");
  const entries = [BACKUP_DB_NAME];
  if (await pathExists(uploadsInTemp)) entries.push("uploads");
  await run("tar", ["-czf", archivePath, "-C", tempDir, ...entries]);

  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\..+/, "")
    .replace("T", "-");
  return { archivePath, tempDir, fileName: `quizforge-backup-${stamp}.tar.gz` };
}

function assertSafeArchiveEntries(list: string[]) {
  for (const entry of list) {
    const normalized = entry.replace(/\\/g, "/");
    if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
      throw new Error("备份包包含绝对路径，已拒绝恢复");
    }
    if (normalized.split("/").includes("..")) {
      throw new Error("备份包包含非法路径，已拒绝恢复");
    }
  }
}

/** 从备份归档恢复数据库与上传文件；恢复后 Prisma 会自动重连。 */
export async function restoreBackupArchive(archivePath: string): Promise<{ uploads: boolean }> {
  const list = await run("tar", ["-tzf", archivePath]);
  const entries = list.split(/\r?\n/).filter(Boolean);
  assertSafeArchiveEntries(entries);

  const tempDir = await mkdtemp(path.join(tmpdir(), "qf-restore-"));
  await run("tar", ["-xzf", archivePath, "-C", tempDir]);

  const restoredDb = path.join(tempDir, BACKUP_DB_NAME);
  if (!(await pathExists(restoredDb))) {
    throw new Error("备份包中缺少数据库文件");
  }
  const file = await open(restoredDb, "r");
  const header = Buffer.alloc(16);
  await file.read(header, 0, 16, 0);
  await file.close();
  if (header.toString("utf8") !== "SQLite format 3\u0000") {
    throw new Error("备份包中的数据库文件无效");
  }

  const dbPath = databaseFilePath();
  await mkdir(path.dirname(dbPath), { recursive: true });

  // 先落到目标目录再原子替换，避免跨文件系统 rename 失败与半写入状态
  const stagedDb = `${dbPath}.restore.tmp`;
  await copyFile(restoredDb, stagedDb);

  // 检查点落盘后再断开，确保 .bak 包含 WAL 中的最新数据
  await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
  await prisma.$disconnect();
  if (await pathExists(dbPath)) {
    await copyFile(dbPath, `${dbPath}.bak`);
  }
  for (const suffix of ["-wal", "-shm"]) {
    await unlink(`${dbPath}${suffix}`).catch(() => undefined);
  }
  try {
    await rename(stagedDb, dbPath);
  } catch {
    await copyFile(stagedDb, dbPath);
    await unlink(stagedDb).catch(() => undefined);
  }

  let restoredUploads = false;
  const uploadsBackup = path.join(tempDir, "uploads");
  if (await pathExists(uploadsBackup)) {
    const stamp = Date.now();
    if (await pathExists(UPLOAD_DIR)) {
      await rename(UPLOAD_DIR, `${UPLOAD_DIR}.bak-${stamp}`);
    }
    await mkdir(path.dirname(UPLOAD_DIR), { recursive: true });
    await cp(uploadsBackup, UPLOAD_DIR, { recursive: true });
    restoredUploads = true;
  }

  await prisma.$connect();
  await applySqlitePragmas();
  // 确认新数据库可正常读取，避免返回成功后所有请求都超时
  await prisma.user.count();
  await rm(tempDir, { recursive: true, force: true });
  return { uploads: restoredUploads };
}

/** 清理备份临时目录。 */
export async function removeBackupTemp(tempDir: string) {
  await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
}
