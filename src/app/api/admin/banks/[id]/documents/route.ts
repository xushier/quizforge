import { prisma } from "@/lib/db";
import { fail, ok, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { extractTextFromFile, splitText } from "@/lib/file-text";
import { saveUpload } from "@/lib/storage";
import { getAIConfig } from "@/lib/settings";
import { ocrImageWithAI } from "@/lib/ai";

export const maxDuration = 300;

const MAX_SIZE = 30 * 1024 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请上传知识文档");
  if (file.size > MAX_SIZE) return fail("文件不能超过 30MB");

  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";

  try {
    const extracted = await extractTextFromFile(buffer, file.name, file.type);
    if (extracted.isImage) {
      const config = await getAIConfig();
      if (!config) return fail("图片知识文档需要先配置 AI 接口用于文字识别");
      text = await ocrImageWithAI(config, extracted.imageBase64!, extracted.imageMime || "image/png");
    } else {
      text = extracted.text;
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : "文档解析失败");
  }

  if (!text.trim()) return fail("文档中没有可提取的文字内容");

  const stored = await saveUpload(buffer, file.name, "doc");
  const limitedText = text.slice(0, 1_000_000);
  const chunks = splitText(limitedText, 1000, 100);

  const document = await prisma.knowledgeDocument.create({
    data: {
      bankId: id,
      name: file.name,
      mimeType: file.type || stored.mimeType,
      path: stored.filename,
      size: file.size,
      textContent: limitedText,
      status: "ready",
      chunks: {
        create: chunks.map((content, index) => ({ content, position: index })),
      },
    },
  });

  return ok({
    document: {
      id: document.id,
      name: document.name,
      size: document.size,
      chunkCount: chunks.length,
      createdAt: document.createdAt,
    },
  });
}
