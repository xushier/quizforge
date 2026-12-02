import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);

  const [groupGrants, userGrants, groups, users] = await Promise.all([
    prisma.bankGroupGrant.findMany({ where: { bankId: id } }),
    prisma.bankUserGrant.findMany({ where: { bankId: id } }),
    prisma.group.findMany({ orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { role: "user", status: "active" },
      select: { id: true, username: true, displayName: true, groupId: true },
      orderBy: { displayName: "asc" },
    }),
  ]);

  return ok({
    groupIds: groupGrants.map((item) => item.groupId),
    userIds: userGrants.map((item) => item.userId),
    groups,
    users,
  });
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);

  const body = await readJson<{ groupIds?: string[]; userIds?: string[] }>(request);
  const groupIds = (body.groupIds || []).filter((item) => typeof item === "string");
  const userIds = (body.userIds || []).filter((item) => typeof item === "string");

  await prisma.$transaction([
    prisma.bankGroupGrant.deleteMany({ where: { bankId: id } }),
    prisma.bankUserGrant.deleteMany({ where: { bankId: id } }),
    prisma.bankGroupGrant.createMany({
      data: [...new Set(groupIds)].map((groupId) => ({ bankId: id, groupId })),
    }),
    prisma.bankUserGrant.createMany({
      data: [...new Set(userIds)].map((userId) => ({ bankId: id, userId })),
    }),
  ]);

  return ok({ ok: true, groupCount: groupIds.length, userCount: userIds.length });
}
