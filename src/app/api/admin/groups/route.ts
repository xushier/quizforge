import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const groups = await prisma.group.findMany({
    include: { _count: { select: { users: true, bankGrants: true } } },
    orderBy: { createdAt: "asc" },
  });

  return ok({
    items: groups.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      userCount: group._count.users,
      bankCount: group._count.bankGrants,
      createdAt: group.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{ name?: string; description?: string }>(request);
  const name = (body.name || "").trim();
  if (!name) return fail("分组名称不能为空");
  if (name.length > 40) return fail("分组名称不能超过 40 个字符");

  const exists = await prisma.group.findUnique({ where: { name } });
  if (exists) return fail("分组名称已存在");

  const group = await prisma.group.create({
    data: { name, description: (body.description || "").trim() },
  });
  return ok({ id: group.id });
}
