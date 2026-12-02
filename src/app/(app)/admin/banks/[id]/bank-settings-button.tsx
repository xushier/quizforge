"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Settings2, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";

export function BankSettingsButton({
  bankId,
  name,
  description,
}: {
  bankId: string;
  name: string;
  description: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [form, setForm] = useState({ name, description });
  const [loading, setLoading] = useState(false);

  async function save() {
    setLoading(true);
    const result = await apiRequest(`/api/admin/banks/${bankId}`, {
      method: "PATCH",
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("题库信息已更新");
    setOpen(false);
    router.refresh();
  }

  async function remove() {
    setLoading(true);
    const result = await apiRequest(`/api/admin/banks/${bankId}`, { method: "DELETE" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("题库已删除");
    router.push("/admin/banks");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Settings2 /> 题库设置
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>题库设置</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="mb-1 block">题库名称</Label>
              <Input
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              />
            </div>
            <div>
              <Label className="mb-1 block">题库描述</Label>
              <Textarea
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                rows={3}
              />
            </div>
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-sm font-medium text-destructive">危险操作</p>
              <p className="mt-1 text-xs text-muted-foreground">
                删除题库将同时删除其中所有题目、知识文档、练习记录与考试关联，且不可恢复。
              </p>
              <Button variant="destructive" size="sm" className="mt-2" onClick={() => setDeleteOpen(true)}>
                <Trash2 /> 删除题库
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void save()} disabled={loading}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="确认删除题库？"
        description="该操作会删除题库及其全部题目、文档和关联数据，且不可恢复。"
        destructive
        confirmText="确认删除"
        loading={loading}
        onConfirm={remove}
      />
    </>
  );
}
