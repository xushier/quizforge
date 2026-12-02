import { fail, ok, readJson } from "@/lib/api";
import { ensureBootstrap } from "@/lib/bootstrap";
import { createSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  await ensureBootstrap();
  const body = await readJson<{ username?: string; password?: string }>(request);
  const username = (body.username || "").trim();
  const password = body.password || "";
  if (!username || !password) return fail("请输入用户名和密码");

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) return fail("用户名或密码错误", 401);
  if (user.status !== "active") return fail("账号已被禁用，请联系管理员", 403);

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return fail("用户名或密码错误", 401);

  await createSession(user.id);
  return ok({ ok: true, role: user.role });
}
