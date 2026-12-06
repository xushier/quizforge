import { prisma } from "./db";
import type { SessionUser } from "./auth";

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  "bank.create": "创建题库",
  "bank.update": "修改题库",
  "bank.delete": "删除题库",
  "bank.import": "导入题目",
  "bank.export": "导出题库",
  "bank.import_archive": "导入题库归档",
  "bank.clear_analysis": "清空解析",
  "bank.generate_analysis": "AI 生成解析",
  "bank.ai_extract": "AI 提取题目",
  "bank.generate_questions": "AI 生成题目",
  "question.create": "新增题目",
  "question.update": "修改题目",
  "question.delete": "删除题目",
  "question.batch_delete": "批量删除题目",
  "question.batch_tags": "批量修改标签",
  "exam.create": "创建考试",
  "exam.update": "修改考试",
  "exam.delete": "删除考试",
  "user.create": "创建用户",
  "user.update": "修改用户",
  "user.delete": "删除用户",
  "user.reset_password": "重置密码",
  "settings.update": "更新系统设置",
  "backup.restore": "恢复数据备份",
  "grants.update": "更新题库授权",
};

export function getClientIp(request?: Request): string {
  if (!request) return "";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    ""
  ).slice(0, 64);
}

/** 写入审计日志；失败不影响业务操作。 */
export async function writeAudit(input: {
  user?: SessionUser | null;
  action: string;
  targetType?: string;
  targetId?: string;
  detail?: string;
  request?: Request;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.user?.id || null,
        username: input.user?.username || "system",
        action: input.action,
        targetType: input.targetType || "",
        targetId: input.targetId || "",
        detail: (input.detail || "").slice(0, 1000),
        ip: getClientIp(input.request),
      },
    });
  } catch {
    // 审计失败不阻断主流程
  }
}
