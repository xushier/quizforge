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
