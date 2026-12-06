import { prisma } from "@/lib/db";
import { fail, ok, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { inspectBankQuality } from "@/lib/question-quality";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;

  const bank = await prisma.questionBank.findUnique({ where: { id }, select: { id: true } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  return ok(await inspectBankQuality(id));
}
