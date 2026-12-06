import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { safeJson } from "@/lib/utils";
import { writeAudit } from "@/lib/audit";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) return fail("考试不存在", 404);

  const body = await readJson<{
    title?: string;
    description?: string;
    startAt?: string;
    endAt?: string | null;
    status?: string;
    duration?: number;
    allowEarlySubmit?: boolean;
  }>(request);

  const data: Record<string, unknown> = {};
  if (typeof body.title === "string") {
    if (!body.title.trim()) return fail("考试名称不能为空");
    data.title = body.title.trim();
  }
  if (typeof body.description === "string") data.description = body.description.trim();
  if (typeof body.startAt === "string" && body.startAt) {
    const startAt = new Date(body.startAt);
    if (Number.isNaN(startAt.getTime())) return fail("开始时间格式不正确");
    data.startAt = startAt;
  }
  if (body.endAt === null) data.endAt = null;
  if (typeof body.endAt === "string" && body.endAt) {
    const endAt = new Date(body.endAt);
    if (Number.isNaN(endAt.getTime())) return fail("截止时间格式不正确");
    data.endAt = endAt;
  }
  if (body.status === "closed") data.status = "closed";
  if (body.status === "scheduled") data.status = "scheduled";

  if (typeof body.duration === "number" || typeof body.allowEarlySubmit === "boolean") {
    const config = safeJson<Record<string, unknown>>(exam.config, {});
    if (typeof body.duration === "number") config.duration = Math.max(1, Math.trunc(body.duration) || 60);
    if (typeof body.allowEarlySubmit === "boolean") config.allowEarlySubmit = body.allowEarlySubmit;
    data.config = JSON.stringify(config);
  }

  if (Object.keys(data).length === 0) return fail("没有可更新的内容");
  await prisma.exam.update({ where: { id }, data });
  await writeAudit({
    user: auth.user,
    action: "exam.update",
    targetType: "exam",
    targetId: id,
    detail: `修改考试 ${exam.title}`,
    request,
  });
  return ok({ ok: true });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) return fail("考试不存在", 404);
  await prisma.exam.delete({ where: { id } });
  await writeAudit({
    user: auth.user,
    action: "exam.delete",
    targetType: "exam",
    targetId: id,
    detail: `删除考试 ${exam.title}`,
    request,
  });
  return ok({ ok: true });
}
