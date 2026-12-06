import { prisma } from "@/lib/db";
import { fail, ok, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { writeAudit } from "@/lib/audit";
import { getAIConfig } from "@/lib/settings";
import { extractTextFromFile, splitQuestionBlocks } from "@/lib/file-text";
import { startExtractJob } from "@/lib/ai-jobs";

const MAX_SIZE = 30 * 1024 * 1024;

/** 上传文件后立即创建后台提取任务，前端轮询任务进度并在完成后预览草稿。 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请上传题库文件或图片");
  if (file.size > MAX_SIZE) return fail("文件不能超过 30MB");

  const running = await prisma.aiJob.findFirst({
    where: { bankId: id, type: "extract", status: { in: ["pending", "running"] } },
    orderBy: { createdAt: "desc" },
  });
  if (running) return fail("该题库已有提取任务进行中，请等待完成后再试", 409);

  let extracted;
  try {
    extracted = await extractTextFromFile(Buffer.from(await file.arrayBuffer()), file.name, file.type);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "文件解析失败");
  }

  if (!extracted.isImage && !extracted.text.trim()) {
    return fail("未从文件中提取到文字，若为扫描件请将页面导出为图片后使用图片识别");
  }

  const total = extracted.isImage ? 1 : Math.min(60, splitQuestionBlocks(extracted.text, 1800).length);
  const job = await prisma.aiJob.create({
    data: {
      bankId: id,
      type: "extract",
      total,
      createdById: auth.user?.id,
    },
  });
  startExtractJob(
    job.id,
    config,
    {
      text: extracted.isImage ? undefined : extracted.text,
      imageBase64: extracted.isImage ? extracted.imageBase64 : undefined,
      imageMime: extracted.isImage ? extracted.imageMime : undefined,
    },
    total
  );
  await writeAudit({
    user: auth.user,
    action: "bank.ai_extract",
    targetType: "bank",
    targetId: id,
    detail: `AI 提取文件 ${file.name}`,
    request,
  });
  return ok({ jobId: job.id, total });
}
