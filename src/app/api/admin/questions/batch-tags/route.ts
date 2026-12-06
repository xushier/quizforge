import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { safeJson } from "@/lib/utils";

/** 批量添加、移除或覆盖题目标签。 */
export async function POST(request: Request) {
  const auth = await requireApiAdmin();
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
    select: { id: true, tags: true },
  });
  if (questions.length === 0) return fail("题目不存在", 404);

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

  return ok({ updated: questions.length });
}
