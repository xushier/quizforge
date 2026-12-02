import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { UserManagement } from "./user-management";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const admin = await requirePageAdmin();
  const [groups, users] = await Promise.all([
    prisma.group.findMany({
      include: { _count: { select: { users: true, bankGrants: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      include: { group: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return (
    <div>
      <PageHeader title="用户与分组" description="管理登录账号、用户分组与角色权限" />
      <UserManagement
        currentUserId={admin.id}
        groups={groups.map((group) => ({
          id: group.id,
          name: group.name,
          description: group.description,
          userCount: group._count.users,
          bankCount: group._count.bankGrants,
        }))}
        users={users.map((user) => ({
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          role: user.role,
          status: user.status,
          groupId: user.groupId,
          groupName: user.group?.name ?? null,
          createdAt: user.createdAt.toISOString(),
          lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
