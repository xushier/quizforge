import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { syncDerivedDescendants } from "@/lib/derive";
import { questionFingerprint } from "@/lib/fingerprint";
import { validateQuestionInput } from "@/lib/question";
import { writeAudit } from "@/lib/audit";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const existing = await prisma.question.findUnique({ where: { id } });
  if (!existing) return fail("题目不存在", 404);
  if (!(await canManageBank(auth.user, existing.bankId))) return fail("没有该题库的管理权限", 403);

  const body = await readJson<{
    type?: string;
    content?: string;
    options?: unknown;
    answer?: unknown;
    analysis?: string;
    difficulty?: number;
    tags?: unknown;
  }>(request);

  const validated = validateQuestionInput(
    body.type || existing.type,
    body.content ?? existing.content,
    body.options ?? JSON.parse(existing.options || "[]"),
    body.answer ?? JSON.parse(existing.answer || '""')
  );
  if (validated.error || !validated.type || !validated.options || !validated.answer) {
    return fail(validated.error || "题目格式不正确");
  }

  const tags = Array.isArray(body.tags)
    ? JSON.stringify(body.tags.map((item) => String(item).trim()).filter(Boolean).slice(0, 10))
    : existing.tags;

  const updated = await prisma.question.update({
    where: { id },
    data: {
      type: validated.type,
      content: validated.content!,
      options: JSON.stringify(validated.options),
      answer: validated.answer,
      analysis: typeof body.analysis === "string" ? body.analysis.trim() : existing.analysis,
      difficulty:
        body.difficulty === undefined
          ? existing.difficulty
          : Math.min(3, Math.max(1, Number(body.difficulty) || 1)),
      tags,
      fingerprint: questionFingerprint(validated.type, validated.content!, validated.options),
    },
  });

  await syncDerivedDescendants(id);
  await writeAudit({
    user: auth.user,
    action: "question.update",
    targetType: "question",
    targetId: id,
    detail: `修改题目（题库 ${existing.bankId}）`,
    request,
  });

  return ok({ question: updated });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const existing = await prisma.question.findUnique({ where: { id } });
  if (!existing) return fail("题目不存在", 404);
  if (!(await canManageBank(auth.user, existing.bankId))) return fail("没有该题库的管理权限", 403);
  await prisma.question.delete({ where: { id } });
  await writeAudit({
    user: auth.user,
    action: "question.delete",
    targetType: "question",
    targetId: id,
    detail: `删除题目（题库 ${existing.bankId}）`,
    request,
  });
  return ok({ ok: true });
}
