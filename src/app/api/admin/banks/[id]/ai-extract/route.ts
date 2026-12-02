import { prisma } from "@/lib/db";
import { fail, ok, requireApiAdmin } from "@/lib/api";
import { getAIConfig } from "@/lib/settings";
import { extractTextFromFile } from "@/lib/file-text";
import { extractQuestionsWithAI } from "@/lib/ai";

export const maxDuration = 300;

const MAX_SIZE = 30 * 1024 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);

  const config = await getAIConfig();
  if (!config) return fail("请先在系统设置中配置 AI 接口");

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请上传题库文件或图片");
  if (file.size > MAX_SIZE) return fail("文件不能超过 30MB");

  let extracted;
  try {
    extracted = await extractTextFromFile(Buffer.from(await file.arrayBuffer()), file.name, file.type);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "文件解析失败");
  }

  if (!extracted.isImage && !extracted.text.trim()) {
    return fail("未从文件中提取到文字，若为扫描件请将页面导出为图片后使用图片识别");
  }

  try {
    const result = await extractQuestionsWithAI(config, {
      text: extracted.isImage ? undefined : extracted.text,
      imageBase64: extracted.isImage ? extracted.imageBase64 : undefined,
      imageMime: extracted.isImage ? extracted.imageMime : undefined,
    });
    if (result.drafts.length === 0) {
      return fail("AI 未识别到题目，请检查文件内容或调整提取提示词");
    }
    return ok({ drafts: result.drafts, warnings: result.warnings });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "AI 识别失败", 502);
  }
}
