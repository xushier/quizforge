"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Lock, Trash2, Unlock } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";

export function ExamAdminActions({ examId, closed }: { examId: string; closed: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function toggleStatus() {
    setLoading(true);
    const result = await apiRequest(`/api/admin/exams/${examId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: closed ? "scheduled" : "closed" }),
    });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(closed ? "考试已重新开放" : "考试已关闭");
    router.refresh();
  }

  async function remove() {
    setLoading(true);
    const result = await apiRequest(`/api/admin/exams/${examId}`, { method: "DELETE" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("考试已删除");
    router.push("/admin/exams");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" asChild>
        <a href={`/api/admin/exams/${examId}/export`}>
          <Download /> 导出成绩
        </a>
      </Button>
      <Button variant="outline" onClick={() => void toggleStatus()} disabled={loading}>
        {closed ? <Unlock /> : <Lock />}
        {closed ? "重新开放" : "关闭考试"}
      </Button>
      <Button variant="destructive" onClick={() => setDeleteOpen(true)} disabled={loading}>
        <Trash2 /> 删除
      </Button>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除考试？"
        description="考试、考生答题记录与成绩将全部删除，且不可恢复。"
        destructive
        confirmText="确认删除"
        loading={loading}
        onConfirm={remove}
      />
    </div>
  );
}
