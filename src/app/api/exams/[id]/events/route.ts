import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";

const ALLOWED_TYPES = new Set([
  "blur",
  "hidden",
  "visible",
  "fullscreen_exit",
  "offline",
  "online",
]);

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const participant = await prisma.examParticipant.findUnique({
    where: { examId_userId: { examId: id, userId: auth.user.id } },
  });
  if (!participant) return fail("你不在本次考试的参与名单中", 403);
  if (participant.status !== "in_progress") return fail("考试尚未开始或已交卷");

  const body = await readJson<{ type?: string; detail?: string }>(request);
  const type = String(body.type || "");
  if (!ALLOWED_TYPES.has(type)) return fail("事件类型不正确");

  await prisma.examEvent.create({
    data: {
      examId: id,
      userId: auth.user.id,
      type,
      detail: String(body.detail || "").slice(0, 200),
    },
  });
  return ok({ ok: true });
}
