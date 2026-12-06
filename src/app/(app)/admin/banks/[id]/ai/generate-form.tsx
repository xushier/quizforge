"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { QUESTION_TYPES, TYPE_LABELS } from "@/lib/constants";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";

export function GenerateQuestionsForm({ bankId, aiReady }: { bankId: string; aiReady: boolean }) {
  const router = useRouter();
  const [count, setCount] = useState(5);
  const [types, setTypes] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState(2);
  const [topic, setTopic] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, total: 0 });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/admin/ai-jobs/${jobId}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          toast.error(data.error || "获取任务进度失败");
          setRunning(false);
          setJobId(null);
          return;
        }
        const job = data.job as { status: string; total: number; processed: number; message: string };
        setProgress({ processed: job.processed, total: job.total });
        if (job.status === "succeeded") {
          setRunning(false);
          setJobId(null);
          setMessage(job.message || "生成完成");
          toast.success("AI 出题完成，题目已写入题库");
          router.refresh();
        } else if (job.status === "failed") {
          setRunning(false);
          setJobId(null);
          toast.error(job.message || "AI 出题失败");
        }
      } catch {
        if (!cancelled) {
          toast.error("网络异常，任务仍在后台运行");
          setRunning(false);
          setJobId(null);
        }
      }
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId, router]);

  async function generate() {
    setRunning(true);
    setMessage("");
    setProgress({ processed: 0, total: count });
    const result = await apiRequest<{ jobId: string; total: number }>(
      `/api/admin/banks/${bankId}/generate`,
      {
        method: "POST",
        body: JSON.stringify({ count, types, difficulty, topic }),
      }
    );
    if (!result.ok) {
      toast.error(result.error);
      setRunning(false);
      return;
    }
    setJobId(result.data.jobId);
  }

  function toggleType(type: string) {
    setTypes((prev) => (prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wand2 className="h-4 w-4" /> 基于知识库 AI 出题
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!aiReady && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
            尚未配置 AI API Key，请先前往「系统设置 → AI 配置」。
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="mb-1.5 text-sm font-medium">生成数量</p>
            <Input
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(event) => setCount(Math.max(1, Math.min(50, Number(event.target.value) || 1)))}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">难度</p>
            <Select value={String(difficulty)} onChange={(event) => setDifficulty(Number(event.target.value))}>
              <option value="1">简单</option>
              <option value="2">中等</option>
              <option value="3">困难</option>
            </Select>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">命题主题（可选）</p>
            <Input
              placeholder="如：第三章 光合作用"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
            />
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium">题型（不选则自动混合）</p>
          <div className="flex flex-wrap gap-2">
            {QUESTION_TYPES.map((type) => (
              <label
                key={type}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-accent/40"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={types.includes(type)}
                  onChange={() => toggleType(type)}
                />
                {TYPE_LABELS[type]}
              </label>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void generate()} disabled={running || !aiReady}>
            {running ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {running ? "生成中…" : "开始生成"}
          </Button>
          {running && progress.total > 0 && (
            <Badge variant="soft">
              已处理 {progress.processed}/{progress.total}
            </Badge>
          )}
          {message && <span className="text-xs text-muted-foreground">{message}</span>}
        </div>
        <p className="text-xs text-muted-foreground">
          生成结果会自动校验格式、按指纹去重后直接写入题库，并附加「AI生成」标签；任务在服务端运行，可离开本页。
        </p>
      </CardContent>
    </Card>
  );
}
