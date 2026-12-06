import { prisma } from "@/lib/db";
import { fail, ok, requireApiStaff } from "@/lib/api";
import { importBankArchive } from "@/lib/bank-archive";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_SIZE = 200 * 1024 * 1024;

/** 导入题库归档（ZIP 或 JSON），创建新题库。 */
export async function POST(request: Request) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;

  const form = await request.formData().catch(() => null);
  if (!form) return fail("请求格式不正确");
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请选择要导入的归档文件");
  if (file.size > MAX_SIZE) return fail("归档文件不能超过 200MB");
  const nameOverride = String(form.get("name") || "").trim();

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await importBankArchive(buffer, file.name, {
      userId: auth.user.id,
      nameOverride,
    });
    if (auth.user.role === "bank_admin") {
      await prisma.bankUserGrant.create({
        data: { bankId: result.bankId, userId: auth.user.id },
      });
    }
    await writeAudit({
      user: auth.user,
      action: "bank.import_archive",
      targetType: "bank",
      targetId: result.bankId,
      detail: `导入题库 ${result.bankName}：题目 ${result.created} 道，重复 ${result.duplicated}，无效 ${result.invalid}，文档 ${result.documents} 个`,
      request,
    });
    return ok(result);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "导入失败", 400);
  }
}
