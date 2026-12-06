import { prisma } from "@/lib/db";
import { fail, ok, requireApiUser } from "@/lib/api";
import { loadPracticeQuestionPage } from "@/lib/practice-questions";

/** 练习题目分页加载，避免大题库一次性下发全部题目。 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const attempt = await prisma.practiceAttempt.findFirst({
    where: { id, userId: auth.user.id },
    select: { id: true, userId: true, mode: true, questionIds: true, config: true, status: true },
  });
  if (!attempt) return fail("练习不存在", 404);
  if (attempt.status === "submitted") return fail("练习已提交", 400);

  const url = new URL(request.url);
  const offset = Number(url.searchParams.get("offset") || 0);
  const limit = Number(url.searchParams.get("limit") || 40);
  const page = await loadPracticeQuestionPage(attempt, offset, limit);
  return ok(page);
}
