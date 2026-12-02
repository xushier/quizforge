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
    setLoading(true);
    const result = await apiRequest(`/api/exams/${examId}/start`, { method: "POST" });
    if (!result.ok) {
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
