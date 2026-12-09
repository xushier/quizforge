import { prisma } from "./db";
import type { SessionUser } from "./auth";

export type VisibleBankIds = string[] | "all";

/** 管理员可见全部；用户单独授权优先于分组授权（在分组基础上额外开放，单独指定的题库不受分组增减影响）。 */
export async function getVisibleBankIds(user: SessionUser): Promise<VisibleBankIds> {
  if (user.role === "admin") return "all";

  const [directGrants, groupGrants] = await Promise.all([
    prisma.bankUserGrant.findMany({
      where: { userId: user.id },
      select: { bankId: true },
    }),
    user.groupId
      ? prisma.bankGroupGrant.findMany({
          where: { groupId: user.groupId },
          select: { bankId: true },
        })
      : Promise.resolve([]),
  ]);

  return [
    ...new Set([
      ...groupGrants.map((item) => item.bankId),
      ...directGrants.map((item) => item.bankId),
    ]),
  ];
}

export async function canAccessBank(user: SessionUser, bankId: string): Promise<boolean> {
  const visible = await getVisibleBankIds(user);
  if (visible === "all") return true;
  return visible.includes(bankId);
}

/**
 * 题库管理权限：超级管理员可管理全部题库；
 * 题库管理员仅能管理被直接授权的题库（BankUserGrant）。
 */
export async function canManageBank(user: SessionUser, bankId: string): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "bank_admin") return false;
  const grant = await prisma.bankUserGrant.findUnique({
    where: { bankId_userId: { bankId, userId: user.id } },
  });
  return !!grant;
}

/** 批量校验多个题库的管理权限（用于批量题目操作）。 */
export async function canManageBanks(user: SessionUser, bankIds: string[]): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "bank_admin" || bankIds.length === 0) return false;
  const unique = [...new Set(bankIds)];
  const count = await prisma.bankUserGrant.count({
    where: { userId: user.id, bankId: { in: unique } },
  });
  return count === unique.length;
}

export async function canManageQuestion(user: SessionUser, questionId: string): Promise<boolean> {
  const question = await prisma.question.findUnique({ where: { id: questionId }, select: { bankId: true } });
  if (!question) return false;
  return canManageBank(user, question.bankId);
}

/**
 * 统计题库的授权覆盖人数：分组授权内的用户 + 单独授权用户，去重后计数。
 * 统计口径与创建考试一致：按启用的用户账号统计，包含管理员。
 */
export async function getBankCoveredUserCounts(bankIds: string[]): Promise<Map<string, number>> {
  if (bankIds.length === 0) return new Map();

  const [groupGrants, userGrants] = await Promise.all([
    prisma.bankGroupGrant.findMany({
      where: { bankId: { in: bankIds } },
      select: { bankId: true, groupId: true },
    }),
    prisma.bankUserGrant.findMany({
      where: { bankId: { in: bankIds } },
      select: { bankId: true, userId: true },
    }),
  ]);

  const groupIds = [...new Set(groupGrants.map((item) => item.groupId))];
  const directUserIds = [...new Set(userGrants.map((item) => item.userId))];
  if (groupIds.length === 0 && directUserIds.length === 0) {
    return new Map(bankIds.map((id) => [id, 0]));
  }

  const users = await prisma.user.findMany({
    where: {
      status: "active",
      OR: [
        ...(groupIds.length ? [{ groupId: { in: groupIds } }] : []),
        ...(directUserIds.length ? [{ id: { in: directUserIds } }] : []),
      ],
    },
    select: { id: true, groupId: true },
  });

  const userIdsByGroup = new Map<string, string[]>();
  for (const user of users) {
    if (!user.groupId) continue;
    const list = userIdsByGroup.get(user.groupId) || [];
    list.push(user.id);
    userIdsByGroup.set(user.groupId, list);
  }
  const validUserIds = new Set(users.map((user) => user.id));

  const result = new Map<string, number>();
  for (const bankId of bankIds) {
    const covered = new Set<string>();
    for (const grant of groupGrants) {
      if (grant.bankId !== bankId) continue;
      for (const userId of userIdsByGroup.get(grant.groupId) || []) covered.add(userId);
    }
    for (const grant of userGrants) {
      if (grant.bankId === bankId && validUserIds.has(grant.userId)) covered.add(grant.userId);
    }
    result.set(bankId, covered.size);
  }
  return result;
}

export async function getManageableBanks(user: SessionUser) {  if (user.role === "admin") {
    return prisma.questionBank.findMany({ orderBy: { updatedAt: "desc" } });
  }
  if (user.role !== "bank_admin") return [];
  const grants = await prisma.bankUserGrant.findMany({
    where: { userId: user.id },
    select: { bankId: true },
  });
  return prisma.questionBank.findMany({
    where: { id: { in: grants.map((item) => item.bankId) } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getVisibleBanks(user: SessionUser) {
  const visible = await getVisibleBankIds(user);
  if (visible === "all") {
    return prisma.questionBank.findMany({ orderBy: { updatedAt: "desc" } });
  }
  if (visible.length === 0) return [];
  return prisma.questionBank.findMany({
    where: { id: { in: visible } },
    orderBy: { updatedAt: "desc" },
  });
}

/** 用户参与的考试（直接指定或组授权，创建考试时均会生成参与记录）。 */
export async function getParticipatedExams(userId: string) {
  return prisma.examParticipant.findMany({
    where: { userId },
    include: { exam: true },
    orderBy: { exam: { startAt: "desc" } },
  });
}

export function isExamOpen(startAt: Date, endAt: Date | null, duration: number, now = new Date()) {
  if (startAt.getTime() > now.getTime()) return false;
  if (endAt) {
    const deadline = new Date(endAt.getTime() + duration * 60 * 1000);
    if (deadline.getTime() < now.getTime()) return false;
  }
  return true;
}
