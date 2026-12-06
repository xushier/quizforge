import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { canAccessBank } from "@/lib/access";
import { getDailyStatus, todayString } from "@/lib/daily";
import { normalizeType } from "@/lib/question";
import type { QuestionType } from "@/lib/constants";

export async function GET() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  return ok(await getDailyStatus(auth.user));
}

export async function PUT(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{
    bankIds?: string[];
    types?: string[];
    count?: number;
    enabled?: boolean;
  }>(request);

  const bankIds = Array.isArray(body.bankIds)
    ? [...new Set(body.bankIds.filter((id) => typeof id === "string"))]
    : [];
  for (const bankId of bankIds) {
    if (!(await canAccessBank(auth.user, bankId))) return fail("没有该题库的访问权限", 403);
  }
  const types = Array.isArray(body.types)
    ? [
        ...new Set(
          body.types
            .map((type) => normalizeType(String(type)))
            .filter((type): type is QuestionType => type !== null)
        ),
      ]
    : [];
  const count = Math.max(1, Math.min(100, Math.trunc(Number(body.count) || 10)));
  const enabled = body.enabled !== false;

  await prisma.studyPlan.upsert({
    where: { userId: auth.user.id },
    update: {
      bankIds: JSON.stringify(bankIds),
      types: JSON.stringify(types),
      count,
      enabled,
    },
    create: {
      userId: auth.user.id,
      bankIds: JSON.stringify(bankIds),
      types: JSON.stringify(types),
      count,
      enabled,
    },
  });

  return ok({ ok: true, plan: { bankIds, types, count, enabled }, date: todayString() });
}

export async function DELETE() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  await prisma.studyPlan.deleteMany({ where: { userId: auth.user.id } });
  return ok({ ok: true });
}
