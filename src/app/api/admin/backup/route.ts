import { createReadStream } from "fs";
import { Readable } from "stream";
import { fail, requireApiAdmin } from "@/lib/api";
import { createBackupArchive, removeBackupTemp } from "@/lib/backup";

export const runtime = "nodejs";
export const maxDuration = 300;

/** 下载数据库与上传文件备份。 */
export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  try {
    const { archivePath, tempDir, fileName } = await createBackupArchive();
    const stream = Readable.toWeb(createReadStream(archivePath)) as ReadableStream;
    setTimeout(() => void removeBackupTemp(tempDir), 10 * 60 * 1000).unref?.();
    return new Response(stream, {
      headers: {
        "content-type": "application/gzip",
        "content-disposition": `attachment; filename="${fileName}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "备份失败", 500);
  }
}
