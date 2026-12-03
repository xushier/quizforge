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
  const [progress, setProgress] = useState<{
    processed: number;
    updated: number;
    skipped: number;
    remaining: number;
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
    let remaining = emptyAnalysisCount;
    try {
      while (remaining > 0) {
        const result = await apiRequest<{
          processed: number;
          updated: number;
          skipped: number;
          remaining: number;
          errors: string[];
        }>(`/api/admin/banks/${bankId}/generate-analysis`, {
          method: "POST",
          body: JSON.stringify({ limit: 30 }),
        });
        if (!result.ok) {
          toast.error(result.error);
          break;
        }
        processed += result.data.processed;
        updatedTotal += result.data.updated;
        skippedTotal += result.data.skipped;
        remaining = result.data.remaining;
        setProgress({ processed, updated: updatedTotal, skipped: skippedTotal, remaining });
        if (result.data.updated === 0) {
          const detail = result.data.errors[0] ? `：${result.data.errors[0]}` : "";
          toast.warning(`AI 未返回新的解析${detail}`);
          break;
        }
      }
      if (remaining === 0) {
        toast.success(`解析生成完成，共写入 ${updatedTotal} 条`);
      }
    } finally {
      setGenerating(false);
      router.refresh();
    }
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
          <div className="flex items-center gap-2">
            <Badge variant={emptyAnalysisCount > 0 ? "warning" : "success"}>
              {emptyAnalysisCount > 0 ? `${emptyAnalysisCount} 道题暂无解析` : "全部题目已有解析"}
            </Badge>
            <Button onClick={() => void generate()} disabled={generating || !aiReady || emptyAnalysisCount === 0}>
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
          {progress && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <p>
                已处理 {progress.processed} 道题，成功写入 {progress.updated} 条解析，跳过 {progress.skipped} 道，
                剩余 {progress.remaining} 道待处理。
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
    </div>
  );
}
