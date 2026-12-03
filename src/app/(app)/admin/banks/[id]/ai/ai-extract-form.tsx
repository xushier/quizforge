"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ImportDraft } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { formatAnswerValue } from "@/components/question-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileDrop } from "@/components/ui/file-drop";
import { Badge } from "@/components/ui/misc";

export function AIExtractForm({ bankId }: { bankId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<ImportDraft[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<{ created: number; updated: number; merged: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const timer = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  async function upload(file: File) {
    setLoading(true);
    setFileName(file.name);
    setDrafts([]);
    setWarnings([]);
    setImported(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const response = await fetch(`/api/admin/banks/${bankId}/ai-extract`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "AI 提取失败");
        return;
      }
      setDrafts(data.drafts || []);
      setWarnings(data.warnings || []);
      toast.success(`AI 识别出 ${data.drafts?.length || 0} 道题目`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "请求失败");
    } finally {
      setLoading(false);
    }
  }

  async function importAll() {
    setImporting(true);
    const result = await apiRequest<{ created: number; updated: number; merged: number; invalid: number }>(
      `/api/admin/banks/${bankId}/import`,
      {
        method: "PUT",
        body: JSON.stringify({ drafts, conflictStrategy: "old" }),
      }
    );
    setImporting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setImported(result.data);
    toast.success("AI 提取的题目已导入");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" /> 上传文件，由 AI 提取题目
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileDrop
            accept=".pdf,.docx,.txt,.xlsx,.csv,.png,.jpg,.jpeg,.webp"
            disabled={loading}
            onFile={(file) => void upload(file)}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors hover:border-primary/60 hover:bg-accent/30"
          >
            {loading ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="mt-3 text-sm font-medium">AI 正在分段并行提取题目，已用时 {elapsed} 秒…</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  文档已按题目边界分段并行识别，请勿关闭页面
                </p>
              </>
            ) : (
              <>
                <Sparkles className="h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">点击选择或拖拽文件到此处</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  支持 .pdf / .docx / .txt / .xlsx / .csv / .png / .jpg，图片会通过 AI 视觉识别
                </p>
              </>
            )}
          </FileDrop>
          {fileName && <p className="text-xs text-muted-foreground">当前文件：{fileName}</p>}
          <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              AI 提取结果可能存在偏差，导入前请检查题目内容与答案。导入后仍可在题目管理中逐条修改。请在系统设置中先配置好
              AI 接口。
            </p>
          </div>
        </CardContent>
      </Card>

      {warnings.length > 0 && (
        <Card>
          <CardContent className="p-4 text-sm text-amber-700 dark:text-amber-400">
            {warnings.map((warning, index) => (
              <p key={index}>{warning}</p>
            ))}
          </CardContent>
        </Card>
      )}

      {drafts.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>识别结果（{drafts.length} 道题）</CardTitle>
            <Button onClick={() => void importAll()} disabled={importing || !!imported}>
              {importing ? "导入中…" : imported ? "已导入" : "全部导入题库"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {imported && (
              <div className="flex flex-wrap gap-2 rounded-lg bg-emerald-500/10 p-3">
                <Badge variant="success">新增 {imported.created}</Badge>
                <Badge variant="soft">覆盖 {imported.updated}</Badge>
                <Badge variant="outline">合并 {imported.merged}</Badge>
              </div>
            )}
            <div className="space-y-2">
              {drafts.map((draft, index) => (
                <div key={index} className="rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">第 {index + 1} 题</span>
                    <Badge variant="outline">{TYPE_LABELS[draft.type as QuestionType] || draft.type}</Badge>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap font-medium">{draft.content}</p>
                  {draft.options.length > 0 && (
                    <div className="mt-1 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                      {draft.options.map((option) => (
                        <span key={option.key}>
                          {option.key}. {option.text}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                    答案：{formatAnswerValue(draft.type, draft.answer, draft.options)}
                  </p>
                  {draft.analysis && <p className="mt-1 text-xs text-muted-foreground">解析：{draft.analysis}</p>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
