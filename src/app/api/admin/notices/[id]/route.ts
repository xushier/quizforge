import { prisma } from "@/lib/db";
import { fail, ok, requireApiAdmin } from "@/lib/api";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const notice = await prisma.systemNotice.findUnique({ where: { id } });
  if (!notice) return fail("通知不存在", 404);
  await prisma.systemNotice.delete({ where: { id } });
  return ok({ ok: true });
}
