import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const banks = await prisma.questionBank.findMany({
    include: {
      _count: {
        select: { questions: true, groupGrants: true, userGrants: true, documents: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
  return ok({ banks });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const body = await readJson<{ name?: string; description?: string; color?: string }>(request);
  const name = (body.name || "").trim();
  if (!name) return fail("题库名称不能为空");
  if (name.length > 60) return fail("题库名称过长");

  const bank = await prisma.questionBank.create({
    data: {
      name,
      description: (body.description || "").trim(),
      color: body.color || "blue",
      createdById: auth.user.id,
    },
  });
  return ok({ id: bank.id, bank });
}
