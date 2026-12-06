import { prisma } from "@/lib/db";
import { fail, ok, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const document = await prisma.knowledgeDocument.findUnique({ where: { id } });
  if (!document) return fail("文档不存在", 404);
  if (!(await canManageBank(auth.user, document.bankId))) return fail("没有该题库的管理权限", 403);
  await prisma.knowledgeDocument.delete({ where: { id } });
  return ok({ ok: true });
}
