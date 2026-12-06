import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { writeAudit } from "@/lib/audit";
import { getAIConfig } from "@/lib/settings";
import { analysisScopeWhere, startAnalysisJob } from "@/lib/ai-jobs";

/** 创建后台解析任务，前端通过 /api/admin/ai-jobs/[id] 轮询进度。 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");

  const body = await readJson<{ scope?: "missing" | "all" }>(request);
  const scope = body.scope === "all" ? "all" : "missing";

  const chunkCount = await prisma.knowledgeChunk.count({ where: { document: { bankId: id } } });
  if (chunkCount === 0) return fail("该题库还没有知识文档，请先上传");

  const running = await prisma.aiJob.findFirst({
    where: { bankId: id, type: "analysis", status: { in: ["pending", "running"] } },
    orderBy: { createdAt: "desc" },
  });
  if (running) return fail("该题库已有解析任务进行中，请等待完成后再试", 409);

  const where = analysisScopeWhere(id, scope);
  const total = await prisma.question.count({ where });
  if (total === 0) {
    return ok({
      jobId: null,
      total: 0,
      message: scope === "all" ? "题库中没有可处理的题目" : "没有缺失或可疑的解析需要处理",
    });
  }

  const job = await prisma.aiJob.create({
    data: {
      bankId: id,
      type: "analysis",
      scope,
      total,
      createdById: auth.user?.id,
    },
  });
  startAnalysisJob(job.id, id, scope, config);
  await writeAudit({
    user: auth.user,
    action: "bank.generate_analysis",
    targetType: "bank",
    targetId: id,
    detail: `AI 生成解析（${scope === "all" ? "全部" : "缺失"}）共 ${total} 道`,
    request,
  });
  return ok({ jobId: job.id, total });
}
