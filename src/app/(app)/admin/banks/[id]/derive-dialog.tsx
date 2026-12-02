"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { GitBranch } from "lucide-react";
import type { Option } from "@/lib/types";
import { parseOptions } from "@/lib/question";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AdminQuestion } from "./question-editor";

export function DeriveDialog({
  question,
  open,
  onOpenChange,
  onSaved,
}: {
  question: AdminQuestion | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const options = useMemo(() => (question ? parseOptions(question.options) : []), [question]);
  const isChoice = question?.type === "single" || question?.type === "multiple";
  const [mode, setMode] = useState<"judge" | "fill" | "choice">("judge");
  const [optionKey, setOptionKey] = useState(options[0]?.key || "A");
  const [keyword, setKeyword] = useState("");
  const [choiceType, setChoiceType] = useState<"single" | "multiple">("single");
  const [keywords, setKeywords] = useState("");
  const [distractors, setDistractors] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!question) return;
    let rule: Record<string, unknown>;
    if (mode === "judge") {
      rule = { mode: "judge", optionKey };
    } else if (mode === "fill") {
      rule = { mode: "fill", optionKey, keyword: keyword.trim() };
    } else {
      rule = {
        mode: "choice",
        choiceType,
        keywords: keywords.split(/[,，]/).map((item) => item.trim()).filter(Boolean),
        distractors: distractors.split(/[,，]/).map((item) => item.trim()).filter(Boolean),
      };
    }
    setSaving(true);
    const result = await apiRequest(`/api/admin/questions/${question.id}/derive`, {
      method: "POST",
      body: JSON.stringify({ rule }),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("派生题已创建，父题修改时会自动同步");
    onOpenChange(false);
    onSaved();
  }

  const effectiveMode = isChoice ? (mode === "choice" ? "judge" : mode) : "choice";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4" /> 派生题目
          </DialogTitle>
          <DialogDescription>
            从当前题目派生新题目。派生关系建立后，父题修改时派生题会自动同步更新。
          </DialogDescription>
        </DialogHeader>

        {question && (
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="line-clamp-3">{question.content}</p>
              {options.length > 0 && (
                <div className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  {options.map((option: Option) => (
                    <span key={option.key}>
                      {option.key}. {option.text}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isChoice ? (
              <>
                <div>
                  <Label className="mb-1 block">派生方式</Label>
                  <Select
                    value={mode === "fill" ? "fill" : "judge"}
                    onChange={(event) => setMode(event.target.value as "judge" | "fill")}
                  >
                    <option value="judge">将某个选项转为判断题</option>
                    <option value="fill">将某个选项挖空转为填空题</option>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1 block">选择选项</Label>
                  <Select value={optionKey} onChange={(event) => setOptionKey(event.target.value)}>
                    {options.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.key}. {option.text}
                      </option>
                    ))}
                  </Select>
                </div>
                {effectiveMode === "fill" && (
                  <div>
                    <Label className="mb-1 block">自定义挖空内容（可选）</Label>
                    <Input
                      value={keyword}
                      onChange={(event) => setKeyword(event.target.value)}
                      placeholder="留空则使用所选选项的文字挖空"
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
                  当前为判断题，可挖空题干中的关键词派生为单选题或多选题。关键词必须原样出现在题干中。
                </div>
                <div>
                  <Label className="mb-1 block">派生题型</Label>
                  <Select
                    value={choiceType}
                    onChange={(event) => setChoiceType(event.target.value as "single" | "multiple")}
                  >
                    <option value="single">单选题（1 个正确关键词）</option>
                    <option value="multiple">多选题（至少 2 个正确关键词）</option>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1 block">正确关键词（逗号分隔）</Label>
                  <Textarea
                    value={keywords}
                    onChange={(event) => setKeywords(event.target.value)}
                    rows={2}
                    placeholder="例如：30天"
                  />
                </div>
                <div>
                  <Label className="mb-1 block">干扰项（逗号分隔，至少 1 个）</Label>
                  <Textarea
                    value={distractors}
                    onChange={(event) => setDistractors(event.target.value)}
                    rows={2}
                    placeholder="例如：15天, 60天, 90天"
                  />
                </div>
              </>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? "生成中…" : "生成派生题"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
