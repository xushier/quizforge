"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Flag, GitBranch, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { QUESTION_TYPES, TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { cn, safeJson } from "@/lib/utils";
import { parseStoredAnswer } from "@/lib/question";
import { formatAnswerValue } from "@/components/question-view";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/confirm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuestionEditorDialog, type AdminQuestion } from "./question-editor";
import { DeriveDialog } from "./derive-dialog";

export function BankQuestionManager({
  bankId,
  questions,
  total,
  page,
  pageSize,
  type,
  keyword,
  focus,
  tag,
  difficulty,
  tagOptions,
}: {
  bankId: string;
  questions: AdminQuestion[];
  total: number;
  page: number;
  pageSize: number;
  type: string;
  keyword: string;
  focus?: string;
  tag: string;
  difficulty: string;
  tagOptions: string[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(keyword);
  const [selected, setSelected] = useState<string[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AdminQuestion | null>(null);
  const [deriveTarget, setDeriveTarget] = useState<AdminQuestion | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminQuestion | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [batchTagOpen, setBatchTagOpen] = useState(false);
  const [batchTagMode, setBatchTagMode] = useState<"add" | "remove" | "replace">("add");
  const [batchTagText, setBatchTagText] = useState("");
  const [tagSaving, setTagSaving] = useState(false);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function navigate(next: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("focus");
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push(`?${params.toString()}`);
  }

  function refresh() {
    setSelected([]);
    router.refresh();
  }

  async function removeOne() {
    if (!deleteTarget) return;
    setLoading(true);
    const result = await apiRequest(`/api/admin/questions/${deleteTarget.id}`, { method: "DELETE" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("题目已删除");
    setDeleteTarget(null);
    refresh();
  }

  async function removeBatch() {
    setLoading(true);
    const result = await apiRequest("/api/admin/questions/batch-delete", {
      method: "POST",
      body: JSON.stringify({ ids: selected }),
    });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`已删除 ${(result.data as { deleted?: number }).deleted ?? selected.length} 道题目`);
    setBatchOpen(false);
    refresh();
  }

  async function saveBatchTags() {
    const tags = batchTagText
      .split(/[,，、\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (tags.length === 0) {
      toast.error("请填写要修改的标签");
      return;
    }
    setTagSaving(true);
    const result = await apiRequest<{ updated?: number }>("/api/admin/questions/batch-tags", {
      method: "POST",
      body: JSON.stringify({ ids: selected, tags, mode: batchTagMode }),
    });
    setTagSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`已更新 ${result.data.updated ?? selected.length} 道题目的标签`);
    setBatchTagOpen(false);
    setBatchTagText("");
    refresh();
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") navigate({ keyword: search || undefined, page: undefined });
            }}
            placeholder="搜索题干，回车确认"
          />
        </div>
        <Select
          value={type}
          onChange={(event) => navigate({ type: event.target.value || undefined, page: undefined })}
          className="lg:w-40"
        >
          <option value="">全部题型</option>
          {QUESTION_TYPES.map((item) => (
            <option key={item} value={item}>
              {TYPE_LABELS[item]}
            </option>
          ))}
        </Select>
        <Select
          value={tag}
          onChange={(event) => navigate({ tag: event.target.value || undefined, page: undefined })}
          className="lg:w-40"
        >
          <option value="">全部标签</option>
          {tagOptions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <Select
          value={difficulty}
          onChange={(event) => navigate({ difficulty: event.target.value || undefined, page: undefined })}
          className="lg:w-36"
        >
          <option value="">全部难度</option>
          <option value="1">难度 1</option>
          <option value="2">难度 2</option>
          <option value="3">难度 3</option>
        </Select>
        {selected.length > 0 && (
          <>
            <Button variant="outline" onClick={() => setBatchTagOpen(true)}>
              <Tag /> 改标签（{selected.length}）
            </Button>
            <Button variant="destructive" onClick={() => setBatchOpen(true)}>
              <Trash2 /> 删除选中（{selected.length}）
            </Button>
          </>
        )}
        <Button
          onClick={() => {
            setEditing(null);
            setEditorOpen(true);
          }}
        >
          <Plus /> 手动录入
        </Button>
      </div>

      {focus && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          <span className="flex items-center gap-1.5">
            <Flag className="h-3.5 w-3.5" /> 正在定位用户纠错反馈的题目
          </span>
          <Link href={`/admin/banks/${bankId}`} className="font-medium underline">
            取消定位
          </Link>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-3">
                <Checkbox
                  checked={questions.length > 0 && selected.length === questions.length}
                  onCheckedChange={() =>
                    setSelected(selected.length === questions.length ? [] : questions.map((item) => item.id))
                  }
                />
              </th>
              <th className="w-24 px-3 py-3 text-left">题型</th>
              <th className="px-3 py-3 text-left">题干</th>
              <th className="w-48 px-3 py-3 text-left">答案</th>
              <th className="w-20 px-3 py-3 text-left">派生</th>
              <th className="w-40 px-3 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {questions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-16 text-center text-sm text-muted-foreground">
                  暂无题目，可通过「手动录入」「导入题目」「AI 提取」添加
                </td>
              </tr>
            ) : (
              questions.map((question) => {
                const answer = parseStoredAnswer(question.type, question.answer);
                const tags = safeJson<string[]>(question.tags, []);
                const options = (() => {
                  try {
                    return JSON.parse(question.options) || [];
                  } catch {
                    return [];
                  }
                })();
                return (
                  <tr
                    key={question.id}
                    className={cn(
                      "border-t align-top",
                      focus === question.id && "bg-amber-500/5 ring-1 ring-inset ring-amber-500/40"
                    )}
                  >
                    <td className="px-3 py-3">
                      <Checkbox
                        checked={selected.includes(question.id)}
                        onCheckedChange={() =>
                          setSelected((prev) =>
                            prev.includes(question.id)
                              ? prev.filter((id) => id !== question.id)
                              : [...prev, question.id]
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant="outline">{TYPE_LABELS[question.type as QuestionType] || question.type}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      <p className="line-clamp-2 max-w-xl whitespace-pre-wrap">{question.content}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {question.status !== "active" && <Badge variant="secondary">已停用</Badge>}
                        {question.difficulty > 1 && (
                          <Badge variant="soft">难度 {question.difficulty}</Badge>
                        )}
                        {tags.slice(0, 3).map((item) => (
                          <Badge key={item} variant="outline">
                            # {item}
                          </Badge>
                        ))}
                        {tags.length > 3 && (
                          <span className="text-[11px] text-muted-foreground">+{tags.length - 3}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">
                      <span className="line-clamp-3">
                        {formatAnswerValue(question.type, answer, options)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {question.parentId ? (
                        <Badge variant="soft">派生题</Badge>
                      ) : question.childCount ? (
                        <Badge variant="outline">{question.childCount} 个派生</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="iconSm"
                          title="编辑"
                          onClick={() => {
                            setEditing(question);
                            setEditorOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          title="派生题目"
                          onClick={() => setDeriveTarget(question)}
                        >
                          <GitBranch className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          title="删除"
                          onClick={() => setDeleteTarget(question)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          共 {total} 道题目 · 第 {page}/{totalPages} 页
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => navigate({ page: String(page - 1) })}
          >
            上一页
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => navigate({ page: String(page + 1) })}
          >
            下一页
          </Button>
        </div>
      </div>

      <QuestionEditorDialog
        bankId={bankId}
        question={editing}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        onSaved={refresh}
      />
      <DeriveDialog
        question={deriveTarget}
        open={!!deriveTarget}
        onOpenChange={(open) => !open && setDeriveTarget(null)}
        onSaved={refresh}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除题目？"
        description="删除后不可恢复；其派生题也会一并删除。"
        destructive
        confirmText="删除"
        loading={loading}
        onConfirm={removeOne}
      />
      <ConfirmDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        title={`删除选中的 ${selected.length} 道题目？`}
        description="删除后不可恢复；相关派生题也会一并删除。"
        destructive
        confirmText="批量删除"
        loading={loading}
        onConfirm={removeBatch}
      />

      <Dialog open={batchTagOpen} onOpenChange={setBatchTagOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>批量修改标签</DialogTitle>
            <DialogDescription>
              将作用于选中的 {selected.length} 道题目，每道题最多保留 10 个标签。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>操作方式</Label>
              <Select
                value={batchTagMode}
                onChange={(event) => setBatchTagMode(event.target.value as "add" | "remove" | "replace")}
              >
                <option value="add">添加标签（保留原有标签）</option>
                <option value="remove">移除标签</option>
                <option value="replace">覆盖标签（清空后设置）</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>标签</Label>
              <Input
                value={batchTagText}
                onChange={(event) => setBatchTagText(event.target.value)}
                placeholder="多个标签用逗号分隔，例如：高频考点，易错"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchTagOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void saveBatchTags()} disabled={tagSaving}>
              {tagSaving ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
