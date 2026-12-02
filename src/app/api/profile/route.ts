import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";

export async function GET() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    include: { group: true },
  });
  if (!user) return fail("用户不存在", 404);

  return ok({
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    role: user.role,
    groupName: user.group?.name ?? null,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ displayName?: string; email?: string }>(request);
  const displayName = (body.displayName || "").trim();
  const email = (body.email || "").trim();

  if (!displayName) return fail("昵称不能为空");
  if (displayName.length > 40) return fail("昵称不能超过 40 个字符");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("邮箱格式不正确");

  await prisma.user.update({
    where: { id: auth.user.id },
    data: { displayName, email: email || null },
  });
  return ok({ ok: true });
}
