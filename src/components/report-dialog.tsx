"use client";

import { useState } from "react";
import { toast } from "sonner";
import { submitReport } from "@/lib/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/form";

export function ReportDialog({
  questionId,
  open,
  onOpenChange,
}: {
  questionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!questionId) return;
    setSubmitting(true);
    const result = await submitReport(questionId, reason);
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success((result.data as { duplicated?: boolean }).duplicated ? "该题已有待处理的纠错反馈" : "纠错已提交，感谢反馈");
    setReason("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>题目纠错</DialogTitle>
          <DialogDescription>请描述你认为该题存在的问题，管理员会收到反馈并处理。</DialogDescription>
        </DialogHeader>
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="例如：答案有误 / 题干表述不清 / 选项缺失……"
          rows={4}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={() => void submit()} disabled={submitting || !reason.trim()}>
            {submitting ? "提交中…" : "提交反馈"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
