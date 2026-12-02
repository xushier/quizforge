import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const group = await prisma.group.findUnique({ where: { id } });
  if (!group) return fail("分组不存在", 404);

  const body = await readJson<{ name?: string; description?: string }>(request);
  const data: Record<string, unknown> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return fail("分组名称不能为空");
    const exists = await prisma.group.findFirst({ where: { name, NOT: { id } } });
    if (exists) return fail("分组名称已存在");
    data.name = name;
  }
  if (typeof body.description === "string") data.description = body.description.trim();

  await prisma.group.update({ where: { id }, data });
  return ok({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const group = await prisma.group.findUnique({ where: { id } });
  if (!group) return fail("分组不存在", 404);

  await prisma.group.delete({ where: { id } });
  return ok({ ok: true });
}
