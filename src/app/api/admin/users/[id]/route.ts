import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return fail("用户不存在", 404);

  const body = await readJson<{
    displayName?: string;
    email?: string;
    role?: string;
    status?: string;
    groupId?: string | null;
    password?: string;
  }>(request);

  const data: Record<string, unknown> = {};
  if (typeof body.displayName === "string") {
    const displayName = body.displayName.trim();
    if (!displayName) return fail("昵称不能为空");
    data.displayName = displayName;
  }
  if (typeof body.email === "string") data.email = body.email.trim() || null;
  if (body.role === "admin" || body.role === "bank_admin" || body.role === "user") {
    if (user.id === auth.user.id && body.role !== "admin") {
      return fail("不能取消自己的管理员权限");
    }
    data.role = body.role;
  }
  if (body.status === "active" || body.status === "disabled") {
    if (user.id === auth.user.id && body.status !== "active") {
      return fail("不能停用当前登录账号");
    }
    data.status = body.status;
  }
  if (body.groupId !== undefined) data.groupId = body.groupId || null;
  if (typeof body.password === "string" && body.password) {
    if (body.password.length < 6) return fail("密码至少 6 位");
    data.passwordHash = await hashPassword(body.password);
  }

  await prisma.user.update({ where: { id }, data });
  if (data.status === "disabled" || data.passwordHash) {
    await prisma.session.deleteMany({ where: { userId: id } });
  }
  await writeAudit({
    user: auth.user,
    action: data.passwordHash ? "user.reset_password" : "user.update",
    targetType: "user",
    targetId: id,
    detail: data.passwordHash
      ? `重置用户 ${user.username} 的密码`
      : `修改用户 ${user.username}${data.role ? `，角色 ${String(data.role)}` : ""}${
          data.status ? `，状态 ${String(data.status)}` : ""
        }`,
    request,
  });
  return ok({ ok: true });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  if (id === auth.user.id) return fail("不能删除当前登录账号");
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return fail("用户不存在", 404);

  await prisma.user.delete({ where: { id } });
  await writeAudit({
    user: auth.user,
    action: "user.delete",
    targetType: "user",
    targetId: id,
    detail: `删除用户 ${user.username}`,
    request,
  });
  return ok({ ok: true });
}
