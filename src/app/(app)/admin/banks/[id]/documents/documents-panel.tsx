"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Brain, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileDrop } from "@/components/ui/file-drop";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Badge } from "@/components/ui/misc";

interface DocumentItem {
  id: string;
  name: string;
  size: number;
  chunkCount: number;
  createdAt: string;
}

export function DocumentsPanel({
  bankId,
  documents,
  aiReady,
  emptyAnalysisCount,
}: {
  bankId: string;
  documents: DocumentItem[];
  aiReady: boolean;
  emptyAnalysisCount: number;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [scope, setScope] = useState<"missing" | "all">("missing");
  const [clearScope, setClearScope] = useState<"all" | "suspect" | null>(null);
  const [clearing, setClearing] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    processed: number;
    succeeded: number;
    skipped: number;
    failed: number;
    total: number;
    message: string;
  } | null>(null);

  // 页面刷新后恢复后台解析任务
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`qf-analysis-job:${bankId}`);
      if (saved) {
        setJobId(saved);
        setGenerating(true);
      }
    } catch {
      // 忽略损坏的本地记录
    }
  }, [bankId]);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    const poll = async () => {
      while (!cancelled) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        try {
          const response = await fetch(`/api/admin/ai-jobs/${jobId}`);
          const data = await response.json();
          if (cancelled) return;
          if (!response.ok) {
            toast.error(data.error || "获取任务进度失败");
            break;
          }
          const job = data.job as {
            status: string;
            processed: number;
            succeeded: number;
            skipped: number;
            failed: number;
            total: number;
            message: string;
          };
          setProgress({
            processed: job.processed,
            succeeded: job.succeeded,
            skipped: job.skipped,
            failed: job.failed,
            total: job.total,
            message: job.message,
          });
          if (job.status === "succeeded") {
            toast.success(`解析任务完成：成功 ${job.succeeded}，跳过 ${job.skipped}，失败 ${job.failed}`);
            break;
          }
          if (job.status === "failed") {
            toast.error(job.message || "解析任务失败");
            break;
          }
        } catch (error) {
          if (cancelled) return;
          toast.error(error instanceof Error ? error.message : "请求失败");
          break;
        }
      }
      if (cancelled) return;
      localStorage.removeItem(`qf-analysis-job:${bankId}`);
      setJobId(null);
      setGenerating(false);
      router.refresh();
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [jobId, bankId, router]);

  async function upload(file: File) {
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    const response = await fetch(`/api/admin/banks/${bankId}/documents`, { method: "POST", body: form });
    const data = await response.json();
    setUploading(false);
    if (!response.ok) {
      toast.error(data.error || "上传失败");
      return;
    }
    toast.success(`文档已上传，已切分为 ${data.document.chunkCount} 个知识片段`);
    router.refresh();
  }

  async function remove(id: string) {
    setDeleting(id);
    const result = await apiRequest(`/api/admin/documents/${id}`, { method: "DELETE" });
    setDeleting(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("文档已删除");
    router.refresh();
  }

  async function generate() {
    setGenerating(true);
    setProgress(null);
    const result = await apiRequest<{ jobId: string | null; total: number; message?: string }>(
      `/api/admin/banks/${bankId}/generate-analysis`,
      {
        method: "POST",
        body: JSON.stringify({ scope }),
      }
    );
    if (!result.ok) {
      setGenerating(false);
      toast.error(result.error);
      return;
    }
    if (!result.data.jobId) {
      setGenerating(false);
      toast.success(result.data.message || "没有需要处理的题目");
      return;
    }
    localStorage.setItem(`qf-analysis-job:${bankId}`, result.data.jobId);
    setJobId(result.data.jobId);
  }

  async function clearAnalysis() {
    if (!clearScope) return;
    setClearing(true);
    const result = await apiRequest<{ count: number }>(`/api/admin/banks/${bankId}/clear-analysis`, {
      method: "POST",
      body: JSON.stringify({ scope: clearScope }),
    });
    setClearing(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`已清空 ${result.data.count} 道题的解析`);
    setClearScope(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4" /> 上传知识文档
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileDrop
            accept=".pdf,.docx,.txt,.xlsx,.csv,.png,.jpg,.jpeg,.webp"
            disabled={uploading}
            onFile={(file) => void upload(file)}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors hover:border-primary/60 hover:bg-accent/30"
          >
            {uploading ? (
              <>
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
                <p className="mt-2 text-sm font-medium">正在上传并解析文档…</p>
              </>
            ) : (
              <>
                <FileText className="h-7 w-7 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">点击选择或拖拽知识文档到此处</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  支持 PDF、Word、TXT、Excel、CSV、图片；图片会调用 AI 识别文字
                </p>
              </>
            )}
          </FileDrop>
          {!aiReady && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              图片文档解析与 AI 生成解析需要先在系统设置中配置 AI 接口。
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle>知识文档（{documents.length}）</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={emptyAnalysisCount > 0 ? "warning" : "success"}>
              {emptyAnalysisCount > 0 ? `${emptyAnalysisCount} 道题缺失或解析依据不足` : "全部题目已有解析"}
            </Badge>
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={scope}
              onChange={(event) => setScope(event.target.value === "all" ? "all" : "missing")}
              disabled={generating}
              title="选择解析生成范围"
            >
              <option value="missing">补全缺失/可疑解析</option>
              <option value="all">全量重新解析（覆盖）</option>
            </select>
            <Button
              onClick={() => void generate()}
              disabled={generating || !aiReady || (scope === "missing" && emptyAnalysisCount === 0)}
            >
              {generating ? (
                <>
                  <Loader2 className="animate-spin" /> 生成中…
                </>
              ) : (
                <>
                  <Brain /> AI 生成解析
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
            <span className="text-sm font-medium">解析清理</span>
            <span className="text-xs text-muted-foreground">操作不可恢复，知识文档不受影响</span>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setClearScope("suspect")}
                disabled={generating || clearing}
              >
                清空可疑解析
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => setClearScope("all")}
                disabled={generating || clearing}
              >
                清空所有解析
              </Button>
            </div>
          </div>

          {progress && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <p>
                已处理 {progress.processed}
                {progress.total > 0 ? ` / 共 ${progress.total}` : ""} 道题，成功写入 {progress.succeeded} 条，跳过{" "}
                {progress.skipped} 道，失败 {progress.failed} 道。
              </p>
              {progress.message && <p className="mt-1 text-xs text-muted-foreground">{progress.message}</p>}
              {generating && (
                <p className="mt-1 text-xs text-muted-foreground">
                  任务在服务端后台运行，可以离开本页；返回后会自动恢复进度。
                </p>
              )}
            </div>
          )}

          {documents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              暂无知识文档。上传后 AI 可结合文档内容为题目生成解析。
            </p>
          ) : (
            documents.map((document) => (
              <div key={document.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{document.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {(document.size / 1024).toFixed(1)} KB · {document.chunkCount} 个片段 ·{" "}
                    {formatDateTime(document.createdAt)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="iconSm"
                  onClick={() => void remove(document.id)}
                  disabled={deleting === document.id}
                  title="删除文档"
                >
                  {deleting === document.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 text-destructive" />
                  )}
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={clearScope !== null}
        onOpenChange={(open) => {
          if (!open) setClearScope(null);
        }}
        title={clearScope === "suspect" ? "清空可疑解析？" : "清空所有解析？"}
        description={
          clearScope === "suspect"
            ? "将清空包含“未包含、无法依据、仅提供、仅给出、仅包含、缺乏足够”等字眼的解析，之后可重新生成。"
            : "将清空该题库全部题目的解析，操作不可恢复；知识文档不会受影响。"
        }
        destructive
        confirmText="确认清空"
        loading={clearing}
        onConfirm={() => void clearAnalysis()}
      />
    </div>
  );
}
