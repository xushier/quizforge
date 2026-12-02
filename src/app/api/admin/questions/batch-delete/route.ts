import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const body = await readJson<{ ids?: string[] }>(request);
  const ids = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === "string") : [];
  if (ids.length === 0) return fail("请选择要删除的题目");
  const result = await prisma.question.deleteMany({ where: { id: { in: ids } } });
  return ok({ deleted: result.count });
}
