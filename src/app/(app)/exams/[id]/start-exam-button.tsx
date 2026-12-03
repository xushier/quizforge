"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";

export function StartExamButton({ examId, label = "开始考试" }: { examId: string; label?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function start() {
    // 在用户手势中进入全屏，保证浏览器允许自动全屏
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    setLoading(true);
    const result = await apiRequest(`/api/exams/${examId}/start`, { method: "POST" });
    if (!result.ok) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      setLoading(false);
      toast.error(result.error);
      return;
    }
    router.push(`/exams/${examId}/take`);
    router.refresh();
  }

  return (
    <Button size="lg" onClick={() => void start()} disabled={loading}>
      <Play /> {loading ? "正在进入考试…" : label}
    </Button>
  );
}
