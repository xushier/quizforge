import { createWriteStream } from "fs";
import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { fail, ok, requireApiAdmin } from "@/lib/api";
import { restoreBackupArchive } from "@/lib/backup";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_SIZE = 2 * 1024 * 1024 * 1024; // 2GB

/** 上传 tar.gz 备份包并恢复；请求体直接为文件内容。 */
export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  if (!request.body) return fail("请上传备份文件");

  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_SIZE) return fail("备份文件不能超过 2GB");

  const tempDir = await mkdtemp(path.join(tmpdir(), "qf-restore-upload-"));
  const archivePath = path.join(tempDir, "backup.tar.gz");
  try {
    await pipeline(
      Readable.fromWeb(request.body as import("stream/web").ReadableStream),
      createWriteStream(archivePath)
    );
    const result = await restoreBackupArchive(archivePath);
    await writeAudit({
      user: auth.user,
      action: "backup.restore",
      targetType: "backup",
      targetId: "",
      detail: `恢复数据备份，上传文件 ${result.uploads} 个`,
      request,
    });
    return ok({ restored: true, uploads: result.uploads });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "恢复失败", 500);
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
