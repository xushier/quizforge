import { prisma } from "@/lib/db";
import { fail, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { buildBankArchive } from "@/lib/bank-archive";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 300;

/** 导出题库（题库信息 + 题目 + 知识文档原件）为 ZIP。 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;

  const bank = await prisma.questionBank.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const archive = await buildBankArchive(id);
  if (!archive) return fail("题库不存在", 404);

  await writeAudit({
    user: auth.user,
    action: "bank.export",
    targetType: "bank",
    targetId: id,
    detail: `导出题库 ${bank.name}（${archive.buffer.length} 字节）`,
    request,
  });

  return new Response(new Uint8Array(archive.buffer), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="bank.zip"; filename*=UTF-8''${encodeURIComponent(
        archive.filename
      )}`,
      "cache-control": "no-store",
    },
  });
}
