import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";

const ROLES = new Set(["admin", "bank_admin", "user"]);

export async function GET(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const keyword = (searchParams.get("keyword") || "").trim();
  const groupId = searchParams.get("groupId") || "";

  const users = await prisma.user.findMany({
    where: {
      ...(keyword
        ? { OR: [{ username: { contains: keyword } }, { displayName: { contains: keyword } }] }
        : {}),
      ...(groupId ? { groupId } : {}),
    },
    include: { group: true },
    orderBy: { createdAt: "asc" },
  });

  return ok({
    items: users.map((user) => ({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      status: user.status,
      groupId: user.groupId,
      groupName: user.group?.name ?? null,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{
    username?: string;
    password?: string;
    displayName?: string;
    email?: string;
    role?: string;
    groupId?: string;
  }>(request);

  const username = (body.username || "").trim();
  const password = body.password || "";
  const displayName = (body.displayName || "").trim() || username;
  const role = body.role && ROLES.has(body.role) ? body.role : "user";

  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
    return fail("用户名需为 3-32 位字母、数字、下划线、点或短横线");
  }
  if (password.length < 6) return fail("密码至少 6 位");

  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) return fail("用户名已存在");

  const user = await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword(password),
      displayName,
      email: (body.email || "").trim() || null,
      role,
      groupId: body.groupId || null,
    },
  });
  await writeAudit({
    user: auth.user,
    action: "user.create",
    targetType: "user",
    targetId: user.id,
    detail: `创建用户 ${username}（${role}）`,
    request,
  });

  return ok({ id: user.id });
}
