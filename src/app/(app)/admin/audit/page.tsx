import { History, Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { AUDIT_ACTION_LABELS } from "@/lib/audit";
import { formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Input } from "@/components/ui/form";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; action?: string; keyword?: string }>;
}) {
  await requirePageAdmin();
  const query = await searchParams;
  const page = Math.max(1, Number(query.page) || 1);
  const action = (query.action || "").trim();
  const keyword = (query.keyword || "").trim();

  const where = {
    ...(action ? { action } : {}),
    ...(keyword
      ? {
          OR: [
            { username: { contains: keyword } },
            { detail: { contains: keyword } },
            { targetId: { contains: keyword } },
          ],
        }
      : {}),
  };

  const [logs, total, actions] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { action: "asc" } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        title="审计日志"
        description="记录题库导入、题目删除、清空解析、用户与设置变更等敏感操作，便于追溯"
      />

      <form method="get" className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="keyword" defaultValue={keyword} className="pl-9" placeholder="搜索用户名、详情或对象 ID" />
        </div>
        <select
          name="action"
          defaultValue={action}
          className="h-10 rounded-md border bg-background px-3 text-sm sm:w-52"
        >
          <option value="">全部操作</option>
          {actions.map((item) => (
            <option key={item.action} value={item.action}>
              {AUDIT_ACTION_LABELS[item.action] || item.action}（{item._count._all}）
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-10 rounded-md border bg-card px-4 text-sm font-medium hover:bg-accent"
        >
          筛选
        </button>
      </form>

      {logs.length === 0 ? (
        <EmptyState icon={<History />} title="暂无审计记录" description="敏感操作发生后会自动记录在这里" />
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 text-left">时间</th>
                      <th className="px-4 py-3 text-left">操作人</th>
                      <th className="px-4 py-3 text-left">操作</th>
                      <th className="px-4 py-3 text-left">对象</th>
                      <th className="px-4 py-3 text-left">详情</th>
                      <th className="px-4 py-3 text-left">IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id} className="border-t align-top">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline">{log.username || "system"}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="soft">{AUDIT_ACTION_LABELS[log.action] || log.action}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {log.targetType}
                          {log.targetId ? ` · ${log.targetId.slice(0, 10)}…` : ""}
                        </td>
                        <td className="max-w-[420px] px-4 py-3">{log.detail || "-"}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{log.ip || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              共 {total} 条，第 {page}/{totalPages} 页
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <a
                  className="rounded-md border px-3 py-1.5 hover:bg-accent"
                  href={`?${new URLSearchParams({ ...(action ? { action } : {}), ...(keyword ? { keyword } : {}), page: String(page - 1) })}`}
                >
                  上一页
                </a>
              )}
              {page < totalPages && (
                <a
                  className="rounded-md border px-3 py-1.5 hover:bg-accent"
                  href={`?${new URLSearchParams({ ...(action ? { action } : {}), ...(keyword ? { keyword } : {}), page: String(page + 1) })}`}
                >
                  下一页
                </a>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
