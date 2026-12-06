import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { questionFingerprint } from "@/lib/fingerprint";
import { validateQuestionInput } from "@/lib/question";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const body = await readJson<{
    type?: string;
    content?: string;
    options?: unknown;
    answer?: unknown;
    analysis?: string;
    difficulty?: number;
    tags?: unknown;
    parentId?: string;
  }>(request);

  const validated = validateQuestionInput(body.type || "", body.content || "", body.options, body.answer);
  if (validated.error || !validated.type || !validated.options || !validated.answer) {
    return fail(validated.error || "题目格式不正确");
  }

  const tags = Array.isArray(body.tags)
    ? body.tags.map((item) => String(item).trim()).filter(Boolean).slice(0, 10)
    : [];

  if (body.parentId) {
    const parent = await prisma.question.findUnique({ where: { id: body.parentId } });
    if (!parent || parent.bankId !== id) return fail("父题不存在", 404);
  }

  const question = await prisma.question.create({
    data: {
      bankId: id,
      type: validated.type,
      content: validated.content!,
      options: JSON.stringify(validated.options),
      answer: validated.answer,
      analysis: (body.analysis || "").trim(),
      difficulty: Math.min(3, Math.max(1, Number(body.difficulty) || 1)),
      tags: JSON.stringify(tags),
      fingerprint: questionFingerprint(validated.type, validated.content!, validated.options),
      parentId: body.parentId || null,
    },
  });

  return ok({ question });
}
