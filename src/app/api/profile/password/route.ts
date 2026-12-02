import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/auth";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ oldPassword?: string; newPassword?: string }>(request);
  const oldPassword = body.oldPassword || "";
  const newPassword = body.newPassword || "";

  if (!oldPassword || !newPassword) return fail("请填写原密码和新密码");
  if (newPassword.length < 6) return fail("新密码至少 6 位");

  const user = await prisma.user.findUnique({ where: { id: auth.user.id } });
  if (!user) return fail("用户不存在", 404);
  const valid = await verifyPassword(oldPassword, user.passwordHash);
  if (!valid) return fail("原密码不正确");

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword) },
  });
  await prisma.session.deleteMany({ where: { userId: user.id } });

  return ok({ ok: true });
}
