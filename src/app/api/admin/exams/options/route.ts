import { prisma } from "@/lib/db";
import { ok, requireApiAdmin } from "@/lib/api";

export const dynamic = "force-dynamic";

/** 创建考试弹层按需加载的选项数据，避免考试列表页首屏全量查询用户与题库。 */
export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const [banks, groups, users, typeGroups] = await Promise.all([
    prisma.questionBank.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.group.findMany({
      select: { id: true, name: true, _count: { select: { users: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { status: "active" },
      select: {
        id: true,
        displayName: true,
        username: true,
        groupId: true,
        group: { select: { name: true } },
      },
      orderBy: { displayName: "asc" },
    }),
    prisma.question.groupBy({
      by: ["bankId", "type"],
      where: { status: "active" },
      _count: { _all: true },
    }),
  ]);

  const countMap = new Map<string, Record<string, number>>();
  for (const item of typeGroups) {
    const record = countMap.get(item.bankId) || {};
    record[item.type] = item._count._all;
    countMap.set(item.bankId, record);
  }

  return ok({
    banks: banks.map((bank) => ({
      id: bank.id,
      name: bank.name,
      counts: countMap.get(bank.id) || {},
    })),
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      userCount: group._count.users,
    })),
    users: users.map((user) => ({
      id: user.id,
      displayName: user.displayName,
      username: user.username,
      groupName: user.group?.name ?? null,
      groupId: user.groupId,
    })),
  });
}
