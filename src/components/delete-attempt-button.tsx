"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";

/** 删除未完成的练习记录。 */
export function DeleteAttemptButton({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function remove() {
    setLoading(true);
    const result = await apiRequest(`/api/practice/attempts/${attemptId}`, { method: "DELETE" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setOpen(false);
    toast.success("练习记录已删除");
    router.refresh();
  }

  return (
    <>
      <Button
        variant="ghost"
        size="iconSm"
        title="删除这条练习"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="删除这条进行中的练习？"
        description="删除后无法恢复，已作答的内容将一并丢失。"
        confirmText="删除"
        destructive
        loading={loading}
        onConfirm={() => void remove()}
      />
    </>
  );
}
