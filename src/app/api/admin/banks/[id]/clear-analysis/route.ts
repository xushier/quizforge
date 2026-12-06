import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { writeAudit } from "@/lib/audit";
import { UNSUPPORTED_ANALYSIS_KEYWORDS } from "@/lib/ai";

/** 清空题库解析：all=全部，suspect=仅含“依据不足”等字眼的部分。 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const body = await readJson<{ scope?: "all" | "suspect" }>(request);
  const scope = body.scope === "suspect" ? "suspect" : "all";

  const where: Prisma.QuestionWhereInput =
    scope === "suspect"
      ? {
          bankId: id,
          status: "active",
          OR: UNSUPPORTED_ANALYSIS_KEYWORDS.map((keyword) => ({ analysis: { contains: keyword } })),
        }
      : { bankId: id, status: "active", NOT: { analysis: "" } };

  const result = await prisma.question.updateMany({ where, data: { analysis: "" } });
  await writeAudit({
    user: auth.user,
    action: "bank.clear_analysis",
    targetType: "bank",
    targetId: id,
    detail: `清空解析（${scope === "all" ? "全部" : "可疑"}）${result.count} 道`,
    request,
  });
  return ok({ count: result.count });
}
