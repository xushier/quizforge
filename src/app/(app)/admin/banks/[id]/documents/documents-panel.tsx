"use client";

import { useState } from "react";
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
  const [progress, setProgress] = useState<{
    processed: number;
    updated: number;
    skipped: number;
    remaining: number;
    total: number;
  } | null>(null);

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
    let processed = 0;
    let updatedTotal = 0;
    let skippedTotal = 0;
    let total = 0;
    let remaining = 1;
    const excludeIds: string[] = [];
    try {
      while (true) {
        const result = await apiRequest<{
          processed: number;
          processedIds: string[];
          updated: number;
          skipped: number;
          skippedIds: string[];
          remaining: number;
          total: number;
          errors: string[];
        }>(`/api/admin/banks/${bankId}/generate-analysis`, {
          method: "POST",
          body: JSON.stringify({ limit: 30, scope, excludeIds }),
        });
        if (!result.ok) {
          toast.error(result.error);
          break;
        }
        processed += result.data.processed;
        updatedTotal += result.data.updated;
        skippedTotal += result.data.skipped;
        total = result.data.total;
        remaining = result.data.remaining;
        excludeIds.push(...result.data.processedIds);
        setProgress({ processed, updated: updatedTotal, skipped: skippedTotal, remaining, total });
        if (result.data.processed === 0) break;
        if (result.data.updated === 0 && result.data.errors.length > 0) {
          toast.warning(`AI 调用失败：${result.data.errors[0]}`);
          break;
        }
      }
      if (remaining === 0) {
        toast.success(`解析生成完成，共写入 ${updatedTotal} 条`);
      } else if (updatedTotal > 0) {
        toast.warning(`已生成 ${updatedTotal} 条解析，另有 ${remaining} 道题因知识库依据不足未生成`);
      }
    } finally {
      setGenerating(false);
      router.refresh();
    }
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
              {emptyAnalysisCount > 0 ? `${emptyAnalysisCount} 道题暂无解析` : "全部题目已有解析"}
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
                {progress.total > 0 ? ` / 共 ${progress.total}` : ""} 道题，成功写入 {progress.updated} 条解析，跳过{" "}
                {progress.skipped} 道，剩余 {progress.remaining} 道待处理。
              </p>
              {generating ? (
                <p className="mt-1 text-xs text-muted-foreground">正在继续生成，请保持页面打开…</p>
              ) : (
                progress.remaining > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">已停止，可再次点击生成继续处理剩余题目。</p>
                )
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
