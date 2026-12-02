import { prisma } from "@/lib/db";
import { fail, ok, requireApiAdmin } from "@/lib/api";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const document = await prisma.knowledgeDocument.findUnique({ where: { id } });
  if (!document) return fail("文档不存在", 404);
  await prisma.knowledgeDocument.delete({ where: { id } });
  return ok({ ok: true });
}
