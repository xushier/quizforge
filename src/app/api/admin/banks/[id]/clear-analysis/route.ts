import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { UNSUPPORTED_ANALYSIS_KEYWORDS } from "@/lib/ai";

/** 清空题库解析：all=全部，suspect=仅含“依据不足”等字眼的部分。 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);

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
  return ok({ count: result.count });
}
