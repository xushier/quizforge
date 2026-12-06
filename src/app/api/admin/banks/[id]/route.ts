import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { writeAudit } from "@/lib/audit";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const body = await readJson<{ name?: string; description?: string; color?: string }>(request);

  const data: Record<string, string> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return fail("题库名称不能为空");
    data.name = name;
  }
  if (typeof body.description === "string") data.description = body.description.trim();
  if (typeof body.color === "string") data.color = body.color;

  const updated = await prisma.questionBank.update({ where: { id }, data });
  await writeAudit({
    user: auth.user,
    action: "bank.update",
    targetType: "bank",
    targetId: id,
    detail: `更新题库 ${updated.name}`,
    request,
  });
  return ok({ bank: updated });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);
  await prisma.questionBank.delete({ where: { id } });
  await writeAudit({
    user: auth.user,
    action: "bank.delete",
    targetType: "bank",
    targetId: id,
    detail: `删除题库 ${bank.name}`,
    request,
  });
  return ok({ ok: true });
}
