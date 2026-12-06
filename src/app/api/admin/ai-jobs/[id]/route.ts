import { prisma } from "@/lib/db";
import { fail, ok, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import type { ImportDraft } from "@/lib/types";

const STALE_MS = 10 * 60 * 1000;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  let job = await prisma.aiJob.findUnique({ where: { id } });
  if (!job) return fail("任务不存在", 404);
  if (!(await canManageBank(auth.user, job.bankId))) return fail("没有该题库的管理权限", 403);

  // 服务重启后内存中的任务会丢失，超过 10 分钟未更新则标记失败
  if (
    (job.status === "running" || job.status === "pending") &&
    Date.now() - job.updatedAt.getTime() > STALE_MS
  ) {
    job = await prisma.aiJob.update({
      where: { id },
      data: { status: "failed", message: "任务因服务重启或长时间无响应而中断，请重新发起" },
    });
  }

  let result: { drafts: ImportDraft[]; warnings: string[] } | null = null;
  if (job.type === "extract" && job.status === "succeeded" && job.result) {
    try {
      result = JSON.parse(job.result) as { drafts: ImportDraft[]; warnings: string[] };
    } catch {
      result = null;
    }
  }

  return ok({
    job: {
      id: job.id,
      bankId: job.bankId,
      type: job.type,
      status: job.status,
      scope: job.scope,
      total: job.total,
      processed: job.processed,
      succeeded: job.succeeded,
      skipped: job.skipped,
      failed: job.failed,
      message: job.message,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    },
    result,
  });
}
