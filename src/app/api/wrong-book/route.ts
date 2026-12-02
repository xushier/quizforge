import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "";
  const bankId = searchParams.get("bankId") || "";
  const keyword = (searchParams.get("keyword") || "").trim();

  const items = await prisma.wrongQuestion.findMany({
    where: {
      userId: auth.user.id,
      ...(mode ? { mode } : {}),
      question: {
        ...(bankId ? { bankId } : {}),
        ...(keyword ? { content: { contains: keyword } } : {}),
      },
    },
    include: {
      question: { include: { bank: { select: { id: true, name: true } } } },
    },
    orderBy: { lastWrongAt: "desc" },
  });

  return ok({
    items: items.map((item) => ({
      id: item.id,
      mode: item.mode,
      wrongCount: item.wrongCount,
      firstWrongAt: item.firstWrongAt,
      lastWrongAt: item.lastWrongAt,
      questionId: item.questionId,
      bankId: item.question.bankId,
      bankName: item.question.bank.name,
      type: item.question.type,
      content: item.question.content,
      options: item.question.options,
      answer: item.question.answer,
      analysis: item.question.analysis,
    })),
  });
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ ids?: string[]; all?: boolean }>(request);
  if (body.all) {
    const result = await prisma.wrongQuestion.deleteMany({ where: { userId: auth.user.id } });
    return ok({ deleted: result.count });
  }
  const ids = (body.ids || []).filter((id) => typeof id === "string");
  if (ids.length === 0) return fail("缺少要删除的记录");
  const result = await prisma.wrongQuestion.deleteMany({
    where: { id: { in: ids }, userId: auth.user.id },
  });
  return ok({ deleted: result.count });
}
