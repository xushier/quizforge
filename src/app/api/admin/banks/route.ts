import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const banks = await prisma.questionBank.findMany({
    where:
      auth.user.role === "admin"
        ? {}
        : { userGrants: { some: { userId: auth.user.id } } },
    include: {
      _count: {
        select: { questions: true, groupGrants: true, userGrants: true, documents: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
  return ok({ banks });
}

export async function POST(request: Request) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const body = await readJson<{ name?: string; description?: string; color?: string }>(request);
  const name = (body.name || "").trim();
  if (!name) return fail("题库名称不能为空");
  if (name.length > 60) return fail("题库名称过长");

  const bank = await prisma.questionBank.create({
    data: {
      name,
      description: (body.description || "").trim(),
      color: body.color || "blue",
      createdById: auth.user.id,
    },
  });
  // 题库管理员创建后自动获得该题库的管理权限
  if (auth.user.role === "bank_admin") {
    await prisma.bankUserGrant.create({
      data: { bankId: bank.id, userId: auth.user.id },
    });
  }
  await writeAudit({
    user: auth.user,
    action: "bank.create",
    targetType: "bank",
    targetId: bank.id,
    detail: `创建题库 ${bank.name}`,
    request,
  });
  return ok({ id: bank.id, bank });
}
