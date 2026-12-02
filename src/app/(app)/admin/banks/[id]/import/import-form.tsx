"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FileUp, Loader2 } from "lucide-react";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ImportDraft } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { formatAnswerValue } from "@/components/question-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";

interface PreviewItem {
  draft: ImportDraft;
  fingerprint: string;
  status: "new" | "duplicate" | "conflict" | "invalid";
  existingId?: string;
  existingAnswer?: string;
  batchDuplicate?: boolean;
}

interface Summary {
  total: number;
  new: number;
  duplicate: number;
  conflict: number;
  invalid: number;
}

interface ImportResult {
  created: number;
  updated: number;
  merged: number;
  keptOld: number;
  invalid: number;
  errors: string[];
}

export function ImportForm({ bankId }: { bankId: string }) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<PreviewItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [strategy, setStrategy] = useState<"new" | "old" | "manual">("old");
  const [decisions, setDecisions] = useState<Record<string, "new" | "old">>({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState("");

  const conflicts = useMemo(() => preview.filter((item) => item.status === "conflict"), [preview]);
  const validDrafts = useMemo(
    () => preview.filter((item) => item.status !== "invalid").map((item) => item.draft),
    [preview]
  );

  async function upload(file: File) {
    setUploading(true);
    setResult(null);
    setPreview([]);
    setSummary(null);
    setFileName(file.name);
    const form = new FormData();
    form.append("file", file);
    const response = await fetch(`/api/admin/banks/${bankId}/import`, { method: "POST", body: form });
    const data = await response.json();
    setUploading(false);
    if (!response.ok) {
      toast.error(data.error || "文件解析失败");
      return;
    }
    setPreview(data.data.preview);
    setSummary(data.data.summary);
    setDecisions({});
    setStrategy(data.data.summary.conflict > 0 ? "manual" : "old");
  }

  async function doImport() {
    setImporting(true);
    const payloadDrafts = validDrafts;
    const finalDecisions: Record<string, "new" | "old"> = {};
    const style = strategy === "manual" ? "new" : strategy;
    preview.forEach((item, index) => {
      if (item.status !== "conflict") return;
      const key = item.draft.row !== undefined ? String(item.draft.row) : String(index);
      finalDecisions[key] = strategy === "manual" ? decisions[key] || "old" : style;
    });

    const result = await apiRequest<ImportResult>(`/api/admin/banks/${bankId}/import`, {
      method: "PUT",
      body: JSON.stringify({
        drafts: payloadDrafts,
        conflictStrategy: strategy,
        decisions: finalDecisions,
      }),
    });
    setImporting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setResult(result.data);
    toast.success("导入完成");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>第一步：上传题库文件</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors hover:border-primary/60 hover:bg-accent/30">
            {uploading ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="mt-3 text-sm font-medium">正在解析文件…</p>
              </>
            ) : (
              <>
                <FileUp className="h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">点击选择 Excel、CSV 或 TXT 文件</p>
                <p className="mt-1 text-xs text-muted-foreground">支持 .xlsx / .csv / .txt，最大 30MB</p>
              </>
            )}
            <input
              type="file"
              accept=".xlsx,.csv,.txt"
              className="hidden"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
            />
          </label>
          {fileName && <p className="text-xs text-muted-foreground">当前文件：{fileName}</p>}

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 p-3 text-xs">
            <span className="text-muted-foreground">下载导入模板：</span>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/template?format=xlsx">
                <Download /> Excel 模板
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/template?format=csv">
                <Download /> CSV 模板
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/template?format=txt">
                <Download /> TXT 模板
              </a>
            </Button>
          </div>

          <div className="rounded-lg border p-3 text-xs leading-6 text-muted-foreground">
            <p className="font-medium text-foreground">模板说明</p>
            <p>Excel / CSV 列：题型、题干、选项A~F、答案、解析、难度、标签。</p>
            <p>题型填写：单选题 / 多选题 / 判断题 / 填空题 / 问答题（也支持 single、multiple 等英文）。</p>
            <p>选择题答案填字母（多选如 AC）；判断题填 正确/错误；填空题多空用 ||| 分隔；问答题填参考答案。</p>
            <p>TXT 使用「=== 单选题 ===」分隔题型，题目之间用单独一行 --- 分隔。</p>
          </div>
        </CardContent>
      </Card>

      {summary && (
        <Card>
          <CardHeader>
            <CardTitle>第二步：确认导入</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="soft">共 {summary.total} 道</Badge>
              <Badge variant="success">新增 {summary.new}</Badge>
              <Badge variant="outline">重复合并 {summary.duplicate}</Badge>
              <Badge variant="warning">答案冲突 {summary.conflict}</Badge>
              <Badge variant="destructive">格式错误 {summary.invalid}</Badge>
            </div>

            {conflicts.length > 0 && (
              <div className="space-y-3">
                <div>
                  <Label className="mb-1 block">答案冲突处理策略</Label>
                  <Select value={strategy} onChange={(event) => setStrategy(event.target.value as typeof strategy)}>
                    <option value="old">保留旧答案（跳过冲突题）</option>
                    <option value="new">使用新答案（覆盖旧题目）</option>
                    <option value="manual">逐条确认</option>
                  </Select>
                </div>

                {strategy === "manual" && (
                  <div className="max-h-96 space-y-2 overflow-y-auto rounded-lg border p-3">
                    {conflicts.map((item, index) => {
                      const key = item.draft.row !== undefined ? String(item.draft.row) : String(index);
                      return (
                        <div key={key} className="rounded-lg border p-3 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">{TYPE_LABELS[item.draft.type as QuestionType]}</Badge>
                            {item.draft.row !== undefined && (
                              <span className="text-xs text-muted-foreground">第 {item.draft.row} 行</span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 font-medium">{item.draft.content}</p>
                          <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                            <div className="rounded-md bg-muted/60 p-2">
                              <p className="text-muted-foreground">旧答案</p>
                              <p className="mt-1">
                                {item.existingAnswer
                                  ? formatAnswerValue(
                                      item.draft.type,
                                      (() => {
                                        try {
                                          return JSON.parse(item.existingAnswer);
                                        } catch {
                                          return item.existingAnswer;
                                        }
                                      })(),
                                      item.draft.options
                                    )
                                  : "-"}
                              </p>
                            </div>
                            <div className="rounded-md bg-primary/5 p-2">
                              <p className="text-muted-foreground">新答案</p>
                              <p className="mt-1">
                                {formatAnswerValue(item.draft.type, item.draft.answer, item.draft.options)}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2 flex gap-3">
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                              <input
                                type="radio"
                                checked={(decisions[key] || "old") === "old"}
                                onChange={() => setDecisions((prev) => ({ ...prev, [key]: "old" }))}
                              />
                              保留旧答案
                            </label>
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                              <input
                                type="radio"
                                checked={decisions[key] === "new"}
                                onChange={() => setDecisions((prev) => ({ ...prev, [key]: "new" }))}
                              />
                              使用新答案
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="max-h-72 overflow-y-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">行</th>
                    <th className="px-3 py-2 text-left">题型</th>
                    <th className="px-3 py-2 text-left">题干</th>
                    <th className="px-3 py-2 text-left">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((item, index) => (
                    <tr key={item.draft.row ?? index} className="border-t">
                      <td className="px-3 py-2">{item.draft.row ?? index + 1}</td>
                      <td className="px-3 py-2">{TYPE_LABELS[item.draft.type as QuestionType] || item.draft.type}</td>
                      <td className="max-w-md truncate px-3 py-2">{item.draft.content}</td>
                      <td className="px-3 py-2">
                        {item.status === "new" && <Badge variant="success">新增</Badge>}
                        {item.status === "duplicate" && <Badge variant="outline">重复</Badge>}
                        {item.status === "conflict" && <Badge variant="warning">冲突</Badge>}
                        {item.status === "invalid" && (
                          <Badge variant="destructive">{item.draft.error || "格式错误"}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Button onClick={() => void doImport()} disabled={importing || validDrafts.length === 0}>
              {importing ? (
                <>
                  <Loader2 className="animate-spin" /> 正在导入…
                </>
              ) : (
                `确认导入 ${validDrafts.length} 道题`
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card>
          <CardHeader>
            <CardTitle>导入结果</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge variant="success">新增 {result.created}</Badge>
              <Badge variant="soft">覆盖更新 {result.updated}</Badge>
              <Badge variant="outline">重复合并 {result.merged}</Badge>
              <Badge variant="secondary">保留旧答案 {result.keptOld}</Badge>
              <Badge variant="destructive">无效 {result.invalid}</Badge>
            </div>
            {result.errors.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-destructive">
                {result.errors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            )}
            <Button variant="outline" onClick={() => router.push(`/admin/banks/${bankId}`)}>
              返回题库
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
