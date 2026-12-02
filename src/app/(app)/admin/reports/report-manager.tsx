"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ExternalLink, Flag, PencilLine } from "lucide-react";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface ReportItem {
  id: string;
  status: string;
  reason: string;
  note: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
  questionId: string;
  questionContent: string;
  questionType: string;
  bankId: string;
  bankName: string;
  userName: string;
  username: string;
}

export function ReportManager({ items }: { items: ReportItem[] }) {
  const router = useRouter();
  const [status, setStatus] = useState("pending");
  const [selected, setSelected] = useState<ReportItem | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const filtered = useMemo(
    () => items.filter((item) => !hidden.has(item.id) && (!status || item.status === status)),
    [items, status, hidden]
  );

  async function resolve() {
    if (!selected) return;
    setSaving(true);
    const result = await apiRequest(`/api/admin/reports/${selected.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", note }),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("纠错已处理，已通知提交用户");
    setHidden((prev) => new Set(prev).add(selected.id));
    setSelected(null);
    setNote("");
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="w-40">
          <option value="pending">待处理</option>
          <option value="resolved">已处理</option>
          <option value="">全部</option>
        </Select>
        <Badge variant="outline">共 {filtered.length} 条</Badge>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Flag />} title="没有纠错记录" description="用户在练习或考试中提交的题目纠错会显示在这里" />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div key={item.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{TYPE_LABELS[item.questionType as QuestionType] || item.questionType}</Badge>
                <Badge variant="secondary">{item.bankName}</Badge>
                <Badge variant={item.status === "resolved" ? "success" : "warning"}>
                  {item.status === "resolved" ? "已处理" : "待处理"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {item.userName}（@{item.username}） · {new Date(item.createdAt).toLocaleString("zh-CN")}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-medium">{item.questionContent}</p>
              {item.reason && <p className="mt-1 text-sm text-muted-foreground">反馈：{item.reason}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelected(item);
                    setNote(item.note || "");
                  }}
                >
                  <PencilLine /> 处理
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <Link href={`/admin/banks/${item.bankId}?focus=${item.questionId}`}>
                    <ExternalLink /> 去修改题目
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>处理题目纠错</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                <p className="font-medium">{selected.questionContent}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  题库：{selected.bankName} · 反馈人：{selected.userName}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">反馈内容：{selected.reason || "未填写"}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium">处理备注（会通知提交用户）</p>
                <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="outline" asChild>
                  <Link href={`/admin/banks/${selected.bankId}?focus=${selected.questionId}`}>
                    <ExternalLink /> 跳转到题目修改
                  </Link>
                </Button>
                <Button onClick={() => void resolve()} disabled={saving}>
                  {saving ? "处理中…" : "标记为已处理"}
                </Button>
              </div>
            </div>
          )}
          <DialogFooter />
        </DialogContent>
      </Dialog>
    </div>
  );
}
