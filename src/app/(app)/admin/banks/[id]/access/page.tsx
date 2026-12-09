import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { AccessForm } from "./access-form";

export const dynamic = "force-dynamic";

export default async function AccessPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageAdmin();
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({
    where: { id },
    include: { groupGrants: true, userGrants: true },
  });
  if (!bank) notFound();

  const [groups, users] = await Promise.all([
    prisma.group.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { status: "active" },
      include: { group: { select: { name: true } } },
      orderBy: { displayName: "asc" },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title={`题库授权 · ${bank.name}`}
        description="设置哪些分组或用户可以查看和练习该题库"
        actions={
          <Button variant="outline" asChild>
            <a href={`/admin/banks/${bank.id}`}>
              <ArrowLeft /> 返回题库
            </a>
          </Button>
        }
      />
      <AccessForm
        bankId={bank.id}
        groups={groups.map((group) => ({
          id: group.id,
          name: group.name,
          userCount: group._count.users,
        }))}
        users={users.map((user) => ({
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          groupId: user.groupId,
          groupName: user.group?.name ?? null,
        }))}
        initialGroupIds={bank.groupGrants.map((grant) => grant.groupId)}
        initialUserIds={bank.userGrants.map((grant) => grant.userId)}
      />
    </div>
  );
}
