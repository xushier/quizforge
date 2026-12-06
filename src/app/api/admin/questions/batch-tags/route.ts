import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBanks } from "@/lib/access";
import { safeJson } from "@/lib/utils";
import { writeAudit } from "@/lib/audit";

/** 批量添加、移除或覆盖题目标签。 */
export async function POST(request: Request) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;

  const body = await readJson<{ ids?: unknown; tags?: unknown; mode?: unknown }>(request);
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string") : [];
  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags.map((item) => String(item).trim()).filter(Boolean))].slice(0, 10)
    : [];
  const mode = body.mode === "remove" || body.mode === "replace" ? body.mode : "add";

  if (ids.length === 0) return fail("请选择要修改的题目");
  if (tags.length === 0) return fail("请填写标签");
  if (ids.length > 1000) return fail("一次最多修改 1000 道题目");

  const questions = await prisma.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, tags: true, bankId: true },
  });
  if (questions.length === 0) return fail("题目不存在", 404);
  if (!(await canManageBanks(auth.user, questions.map((question) => question.bankId)))) {
    return fail("没有这些题库的管理权限", 403);
  }

  await prisma.$transaction(
    questions.map((question) => {
      const existing = safeJson<string[]>(question.tags, []);
      const next =
        mode === "replace"
          ? tags
          : mode === "remove"
            ? existing.filter((item) => !tags.includes(item))
            : [...new Set([...existing, ...tags])].slice(0, 10);
      return prisma.question.update({
        where: { id: question.id },
        data: { tags: JSON.stringify(next) },
      });
    })
  );

  await writeAudit({
    user: auth.user,
    action: "question.batch_tags",
    targetType: "question",
    targetId: "",
    detail: `${mode === "add" ? "添加" : mode === "remove" ? "移除" : "覆盖"}标签 ${tags.join("、")}，共 ${questions.length} 道`,
    request,
  });
  return ok({ updated: questions.length });
}
