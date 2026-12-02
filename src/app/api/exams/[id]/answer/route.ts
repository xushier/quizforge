import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";
import { safeJson } from "@/lib/utils";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const participant = await prisma.examParticipant.findUnique({
    where: { examId_userId: { examId: id, userId: auth.user.id } },
  });
  if (!participant) return fail("你不在本次考试的参与名单中", 403);
  if (participant.status !== "in_progress") return fail("考试尚未开始或已交卷");

  const body = await readJson<{ answers?: Record<string, unknown> }>(request);
  if (!body.answers || typeof body.answers !== "object") return fail("缺少答题数据");

  const merged = { ...safeJson<Record<string, unknown>>(participant.answers, {}), ...body.answers };
  await prisma.examParticipant.update({
    where: { id: participant.id },
    data: { answers: JSON.stringify(merged) },
  });
  return ok({ savedAt: Date.now() });
}
