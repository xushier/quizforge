import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const body = await readJson<{ name?: string; description?: string; color?: string }>(request);
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);

  const data: Record<string, string> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return fail("题库名称不能为空");
    data.name = name;
  }
  if (typeof body.description === "string") data.description = body.description.trim();
  if (typeof body.color === "string") data.color = body.color;

  const updated = await prisma.questionBank.update({ where: { id }, data });
  return ok({ bank: updated });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  await prisma.questionBank.delete({ where: { id } });
  return ok({ ok: true });
}
