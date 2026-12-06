import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { getAIConfig } from "@/lib/settings";
import { startGenerateJob } from "@/lib/ai-jobs";
import { normalizeType } from "@/lib/question";
import type { QuestionType } from "@/lib/constants";
import { writeAudit } from "@/lib/audit";

const MAX_COUNT = 50;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;

  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");

  const body = await readJson<{
    count?: number;
    types?: string[];
    difficulty?: number;
    topic?: string;
  }>(request);
  const count = Math.max(1, Math.min(MAX_COUNT, Math.trunc(Number(body.count) || 5)));
  const types = Array.isArray(body.types)
    ? body.types
        .map((type) => normalizeType(String(type)))
        .filter((type): type is QuestionType => type !== null)
    : [];
  const difficulty = [1, 2, 3].includes(Number(body.difficulty)) ? Number(body.difficulty) : 2;
  const topic = String(body.topic || "").trim().slice(0, 200);

  const chunkCount = await prisma.knowledgeChunk.count({ where: { document: { bankId: id } } });
  if (chunkCount === 0) return fail("该题库还没有知识文档，请先上传知识库资料");

  const running = await prisma.aiJob.findFirst({
    where: { bankId: id, type: "generate", status: { in: ["pending", "running"] } },
    orderBy: { createdAt: "desc" },
  });
  if (running) return fail("该题库已有出题任务进行中，请等待完成后再试", 409);

  const job = await prisma.aiJob.create({
    data: {
      bankId: id,
      type: "generate",
      total: count,
      createdById: auth.user.id,
    },
  });
  startGenerateJob(job.id, id, config, { count, types, difficulty, topic });
  await writeAudit({
    user: auth.user,
    action: "bank.generate_questions",
    targetType: "bank",
    targetId: id,
    detail: `生成 ${count} 道，难度 ${difficulty}${topic ? `，主题 ${topic}` : ""}`,
    request,
  });

  return ok({ jobId: job.id, total: count });
}
