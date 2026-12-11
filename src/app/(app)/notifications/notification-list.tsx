"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  type: string;
  level: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const TYPE_LABELS: Record<string, string> = {
  exam: "考试",
  report: "纠错",
  system: "系统",
  practice: "练习",
};

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const filtered = items.filter((item) => !hidden.has(item.id) && (filter === "all" || !item.readAt));

  async function markRead(id: string) {
    const item = items.find((entry) => entry.id === id);
    if (item && !item.readAt) {
      await apiRequest(`/api/notifications/${id}`, { method: "PATCH" });
      router.refresh();
    }
    if (item?.link) router.push(item.link);
  }

  async function markAll() {
    setLoading(true);
    const result = await apiRequest("/api/notifications/read-all", { method: "POST" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("已全部标为已读");
    router.refresh();
  }

  async function remove(id: string) {
    const result = await apiRequest(`/api/notifications/${id}`, { method: "DELETE" });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setHidden((prev) => new Set(prev).add(id));
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          value={filter}
          onChange={(event) => setFilter(event.target.value as "all" | "unread")}
          className="w-36"
        >
          <option value="all">全部通知</option>
          <option value="unread">仅未读</option>
        </Select>
        <Button variant="outline" onClick={() => void markAll()} disabled={loading}>
          <CheckCheck /> 全部标为已读
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Bell />} title="暂无通知" description="考试安排、交卷提醒和系统公告会在这里显示" />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={cn(
                "rounded-xl border bg-card p-4 shadow-1 transition-colors duration-fast motion-reduce:transition-none",
                !item.readAt && "border-primary/40 bg-primary/[0.03]"
              )}
            >
              <div className="flex items-start gap-3">
                <button type="button" onClick={() => void markRead(item.id)} className="min-w-0 flex-1 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="soft">{TYPE_LABELS[item.type] || item.type}</Badge>
                    {item.level === "urgent" && <Badge variant="destructive">紧急</Badge>}
                    {!item.readAt && <span className="h-2 w-2 rounded-full bg-primary" />}
                    <span className="text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleString("zh-CN")}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium">{item.title}</p>
                  {item.content && (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{item.content}</p>
                  )}
                  {item.link && <p className="mt-2 text-xs text-primary">点击查看详情</p>}
                </button>
                <Button
                  variant="ghost"
                  size="iconSm"
                  onClick={() => void remove(item.id)}
                  title="删除通知"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
