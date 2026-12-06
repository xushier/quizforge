import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBanks } from "@/lib/access";
import { writeAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const body = await readJson<{ ids?: string[] }>(request);
  const ids = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === "string") : [];
  if (ids.length === 0) return fail("请选择要删除的题目");

  const questions = await prisma.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, bankId: true },
  });
  if (questions.length === 0) return fail("题目不存在", 404);
  if (!(await canManageBanks(auth.user, questions.map((question) => question.bankId)))) {
    return fail("没有这些题库的管理权限", 403);
  }

  const result = await prisma.question.deleteMany({ where: { id: { in: questions.map((q) => q.id) } } });
  await writeAudit({
    user: auth.user,
    action: "question.batch_delete",
    targetType: "question",
    targetId: "",
    detail: `批量删除 ${result.count} 道题目`,
    request,
  });
  return ok({ deleted: result.count });
}
