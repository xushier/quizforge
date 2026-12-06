import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { applyDeriveRule, type DeriveRule } from "@/lib/derive";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const parent = await prisma.question.findUnique({ where: { id } });
  if (!parent) return fail("题目不存在", 404);
  if (!(await canManageBank(auth.user, parent.bankId))) return fail("没有该题库的管理权限", 403);

  const body = await readJson<{ rule?: DeriveRule; targetBankId?: string }>(request);
  const rule = body.rule;
  if (!rule || !["judge", "fill", "choice"].includes(rule.mode)) {
    return fail("派生规则不正确");
  }

  let targetBankId = parent.bankId;
  if (body.targetBankId && body.targetBankId !== parent.bankId) {
    const target = await prisma.questionBank.findUnique({ where: { id: body.targetBankId } });
    if (!target) return fail("目标题库不存在", 404);
    if (!(await canManageBank(auth.user, target.id))) return fail("没有目标题库的管理权限", 403);
    targetBankId = body.targetBankId;
  }

  const { fields, error } = applyDeriveRule(parent, rule);
  if (!fields) return fail(error || "无法派生题目");

  const child = await prisma.question.create({
    data: {
      bankId: targetBankId,
      parentId: parent.id,
      deriveRule: JSON.stringify(rule),
      type: fields.type,
      content: fields.content,
      options: fields.options,
      answer: fields.answer,
      analysis: fields.analysis,
      tags: fields.tags,
      difficulty: fields.difficulty,
      fingerprint: fields.fingerprint,
    },
  });

  return ok({ question: child });
}
