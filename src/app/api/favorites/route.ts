import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { canAccessBank } from "@/lib/access";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const bankId = searchParams.get("bankId") || undefined;
  const keyword = (searchParams.get("keyword") || "").trim();

  const favorites = await prisma.favorite.findMany({
    where: {
      userId: auth.user.id,
      question: {
        ...(bankId ? { bankId } : {}),
        ...(keyword ? { content: { contains: keyword } } : {}),
      },
    },
    include: {
      question: { include: { bank: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return ok({
    items: favorites.map((item) => ({
      id: item.id,
      createdAt: item.createdAt,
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

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ questionId?: string }>(request);
  if (!body.questionId) return fail("缺少题目 ID");
  const question = await prisma.question.findUnique({ where: { id: body.questionId } });
  if (!question) return fail("题目不存在", 404);

  const visible = await canAccessBank(auth.user, question.bankId);
  if (!visible) return fail("无权访问该题目", 403);

  const existing = await prisma.favorite.findUnique({
    where: { userId_questionId: { userId: auth.user.id, questionId: question.id } },
  });
  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
    return ok({ favorite: false });
  }
  await prisma.favorite.create({ data: { userId: auth.user.id, questionId: question.id } });
  return ok({ favorite: true });
}
