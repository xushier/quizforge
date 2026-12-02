"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { QUESTION_TYPES, TYPE_LABELS, DIFFICULTY_LABELS, type QuestionType } from "@/lib/constants";
import type { Option } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Label, Select, Textarea } from "@/components/ui/form";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface AdminQuestion {
  id: string;
  type: string;
  content: string;
  options: string;
  answer: string;
  analysis: string;
  difficulty: number;
  tags: string;
  status: string;
  parentId: string | null;
  deriveRule: string | null;
  childCount?: number;
}

function parseOptionsSafe(raw: string): Option[] {
  try {
    const value = JSON.parse(raw);
    if (Array.isArray(value)) return value.filter((item) => item && typeof item.text === "string");
  } catch {
    // ignore
  }
  return [];
}

function parseAnswerSafe(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function QuestionEditorDialog({
  bankId,
  question,
  open,
  onOpenChange,
  onSaved,
}: {
  bankId: string;
  question?: AdminQuestion | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const editing = !!question;
  const [type, setType] = useState<QuestionType>("single");
  const [content, setContent] = useState("");
  const [options, setOptions] = useState<Option[]>([
    { key: "A", text: "" },
    { key: "B", text: "" },
    { key: "C", text: "" },
    { key: "D", text: "" },
  ]);
  const [singleAnswer, setSingleAnswer] = useState("A");
  const [multipleAnswer, setMultipleAnswer] = useState<string[]>([]);
  const [judgeAnswer, setJudgeAnswer] = useState("true");
  const [fillAnswer, setFillAnswer] = useState("");
  const [qaAnswer, setQaAnswer] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [difficulty, setDifficulty] = useState(1);
  const [tags, setTags] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (question) {
      setType(question.type as QuestionType);
      setContent(question.content);
      const parsedOptions = parseOptionsSafe(question.options);
      setOptions(
        parsedOptions.length > 0
          ? parsedOptions
          : [
              { key: "A", text: "" },
              { key: "B", text: "" },
              { key: "C", text: "" },
              { key: "D", text: "" },
            ]
      );
      const answer = parseAnswerSafe(question.answer);
      if (question.type === "single") setSingleAnswer(String(answer || "A"));
      if (question.type === "multiple") setMultipleAnswer(Array.isArray(answer) ? answer.map(String) : []);
      if (question.type === "judge") setJudgeAnswer(String(answer) === "false" ? "false" : "true");
      if (question.type === "fill")
        setFillAnswer(Array.isArray(answer) ? answer.join("\n") : String(answer ?? ""));
      if (question.type === "qa") setQaAnswer(String(answer ?? ""));
      setAnalysis(question.analysis);
      setDifficulty(question.difficulty);
      try {
        const parsedTags = JSON.parse(question.tags);
        setTags(Array.isArray(parsedTags) ? parsedTags.join(", ") : "");
      } catch {
        setTags("");
      }
    } else {
      setType("single");
      setContent("");
      setOptions([
        { key: "A", text: "" },
        { key: "B", text: "" },
        { key: "C", text: "" },
        { key: "D", text: "" },
      ]);
      setSingleAnswer("A");
      setMultipleAnswer([]);
      setJudgeAnswer("true");
      setFillAnswer("");
      setQaAnswer("");
      setAnalysis("");
      setDifficulty(1);
      setTags("");
    }
  }, [open, question]);

  const answerValue = useMemo(() => {
    if (type === "single") return singleAnswer;
    if (type === "multiple") return multipleAnswer;
    if (type === "judge") return judgeAnswer;
    if (type === "fill") return fillAnswer;
    return qaAnswer;
  }, [type, singleAnswer, multipleAnswer, judgeAnswer, fillAnswer, qaAnswer]);

  function setOptionText(index: number, text: string) {
    setOptions((prev) => prev.map((option, i) => (i === index ? { ...option, text } : option)));
  }

  function addOption() {
    if (options.length >= 8) return;
    const key = "ABCDEFGH"[options.length];
    setOptions((prev) => [...prev, { key, text: "" }]);
  }

  function removeOption(index: number) {
    if (options.length <= 2) return;
    const next = options
      .filter((_, i) => i !== index)
      .map((option, i) => ({ ...option, key: "ABCDEFGH"[i] }));
    setOptions(next);
    if (!next.some((option) => option.key === singleAnswer)) setSingleAnswer(next[0]?.key || "A");
    setMultipleAnswer((prev) => prev.filter((key) => next.some((option) => option.key === key)));
  }

  async function save() {
    if (!content.trim()) {
      toast.error("题干不能为空");
      return;
    }
    setSaving(true);
    const payload = {
      type,
      content,
      options: type === "single" || type === "multiple" ? options : [],
      answer: answerValue,
      analysis,
      difficulty,
      tags: tags
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean),
    };
    const result = editing
      ? await apiRequest(`/api/admin/questions/${question!.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiRequest(`/api/admin/banks/${bankId}/questions`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(editing ? "题目已更新，派生题已同步" : "题目已添加");
    onOpenChange(false);
    onSaved();
  }

  const typeOptions = QUESTION_TYPES;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "编辑题目" : "手动录入题目"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="mb-1 block">题型</Label>
              <Select value={type} onChange={(event) => setType(event.target.value as QuestionType)}>
                {typeOptions.map((item) => (
                  <option key={item} value={item}>
                    {TYPE_LABELS[item]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label className="mb-1 block">难度</Label>
              <Select value={String(difficulty)} onChange={(event) => setDifficulty(Number(event.target.value))}>
                {[1, 2, 3].map((value) => (
                  <option key={value} value={value}>
                    {DIFFICULTY_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label className="mb-1 block">题干</Label>
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={4}
              placeholder="请输入题目内容；填空题可使用 ____ 表示空格"
            />
          </div>

          {(type === "single" || type === "multiple") && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label>选项（点击勾选正确答案）</Label>
                <Button type="button" variant="outline" size="sm" onClick={addOption} disabled={options.length >= 8}>
                  <Plus /> 添加选项
                </Button>
              </div>
              <div className="space-y-2">
                {options.map((option, index) => {
                  const checked =
                    type === "single" ? singleAnswer === option.key : multipleAnswer.includes(option.key);
                  return (
                    <div key={option.key} className="flex items-center gap-2">
                      <span className="w-6 text-center text-sm font-semibold">{option.key}</span>
                      <Input
                        value={option.text}
                        onChange={(event) => setOptionText(index, event.target.value)}
                        placeholder={`选项 ${option.key}`}
                      />
                      <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => {
                            if (type === "single") setSingleAnswer(option.key);
                            else
                              setMultipleAnswer((prev) =>
                                prev.includes(option.key)
                                  ? prev.filter((key) => key !== option.key)
                                  : [...prev, option.key]
                              );
                          }}
                        />
                        正确
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="iconSm"
                        onClick={() => removeOption(index)}
                        disabled={options.length <= 2}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {type === "judge" && (
            <div>
              <Label className="mb-1 block">正确答案</Label>
              <Select value={judgeAnswer} onChange={(event) => setJudgeAnswer(event.target.value)}>
                <option value="true">正确</option>
                <option value="false">错误</option>
              </Select>
            </div>
          )}

          {type === "fill" && (
            <div>
              <Label className="mb-1 block">填空答案（每行一个空的答案）</Label>
              <Textarea
                value={fillAnswer}
                onChange={(event) => setFillAnswer(event.target.value)}
                rows={3}
                placeholder={"第一空答案\n第二空答案"}
              />
            </div>
          )}

          {type === "qa" && (
            <div>
              <Label className="mb-1 block">参考答案</Label>
              <Textarea value={qaAnswer} onChange={(event) => setQaAnswer(event.target.value)} rows={4} />
            </div>
          )}

          <div>
            <Label className="mb-1 block">解析（可选）</Label>
            <Textarea value={analysis} onChange={(event) => setAnalysis(event.target.value)} rows={3} />
          </div>

          <div>
            <Label className="mb-1 block">标签（用逗号分隔，可选）</Label>
            <Input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="例如：第一章, 重点" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "保存中…" : editing ? "保存修改" : "添加题目"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
