"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Flame, Play, Search, Trash2 } from "lucide-react";
import { MODE_LABELS, TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { formatAnswerValue } from "@/components/question-view";
import { parseOptions, parseStoredAnswer } from "@/lib/question";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/tabs";

export interface WrongItem {
  id: string;
  mode: string;
  wrongCount: number;
  streak: number;
  masteredAt: string | null;
  nextReviewAt: string | null;
  firstWrongAt: string;
  lastWrongAt: string;
  questionId: string;
  bankId: string;
  bankName: string;
  type: string;
  content: string;
  options: string;
  answer: string;
  analysis: string;
}

export function WrongBookList({ items, masteryStreak }: { items: WrongItem[]; masteryStreak: number }) {
  const router = useRouter();
  const [mode, setMode] = useState("");
  const [keyword, setKeyword] = useState("");
  const [showMastered, setShowMastered] = useState(false);
  const [selected, setSelected] = useState<WrongItem | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);

  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          (showMastered || !item.masteredAt) &&
          (!mode || item.mode === mode) &&
          (!keyword.trim() || item.content.includes(keyword.trim()) || item.bankName.includes(keyword.trim()))
      ),
    [items, mode, keyword, showMastered]
  );

  const masteredCount = items.filter((item) => item.masteredAt).length;
  const practiceCount = filtered.filter((item) => !item.masteredAt).length;

  async function remove(ids: string[], all = false) {
    setLoading(true);
    const result = await apiRequest("/api/wrong-book", {
      method: "DELETE",
      body: JSON.stringify(all ? { all: true } : { ids }),
    });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("已移除错题");
    setSelected(null);
    setClearOpen(false);
    router.refresh();
  }

  async function startPractice() {
    if (practiceCount === 0) {
      toast.error("当前筛选下没有待练习的错题");
      return;
    }
    setStarting(true);
    const result = await apiRequest<{ attemptId: string; count: number }>("/api/wrong-book/practice", {
      method: "POST",
      body: JSON.stringify({ ids: filtered.filter((item) => !item.masteredAt).map((item) => item.id) }),
    });
    setStarting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    router.push(`/practice/session/${result.data.attemptId}`);
  }

  function openDetail(item: WrongItem) {
    setSelected(item);
  }

  const options = selected ? parseOptions(selected.options) : [];
  const answer = selected ? parseStoredAnswer(selected.type, selected.answer) : null;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="搜索题干或题库名称"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <Select value={mode} onChange={(event) => setMode(event.target.value)} className="sm:w-44">
          <option value="">全部来源</option>
          <option value="practice">普通练习</option>
          <option value="mock">模拟考试</option>
          <option value="exam">正式考试</option>
        </Select>
        <Button
          variant={showMastered ? "default" : "outline"}
          onClick={() => setShowMastered((value) => !value)}
        >
          <CheckCircle2 /> 已掌握 {masteredCount}
        </Button>
        <Button onClick={() => void startPractice()} disabled={starting || practiceCount === 0}>
          <Play /> 开始错题练习{practiceCount > 0 ? ` (${practiceCount})` : ""}
        </Button>
        <Button variant="outline" onClick={() => setClearOpen(true)} disabled={items.length === 0 || loading}>
          <Trash2 /> 清空
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Flame />}
          title={items.length === 0 ? "错题本是空的" : "没有匹配的错题"}
          description={
            items.length === 0
              ? "练习和考试中答错的题目会自动收录到这里"
              : showMastered
                ? "试试调整筛选条件"
                : "当前错题均已掌握，可点击「已掌握」查看或不定期复习"
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openDetail(item)}
              className="w-full rounded-xl border bg-card p-4 text-left shadow-1 transition-colors duration-fast hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{TYPE_LABELS[item.type as QuestionType] || item.type}</Badge>
                <Badge variant="secondary">{item.bankName}</Badge>
                <Badge variant="soft">{MODE_LABELS[item.mode] || item.mode}</Badge>
                <Badge variant="destructive">答错 {item.wrongCount} 次</Badge>
                {item.masteredAt ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3" /> 已掌握
                  </Badge>
                ) : (
                  <Badge variant="outline">
                    连续答对 {item.streak}/{masteryStreak}
                  </Badge>
                )}
                {item.wrongCount >= 3 && item.mode !== "mock" && (
                  <Badge variant="warning">
                    <Flame className="h-3 w-3" /> 高频错题
                  </Badge>
                )}
                <span className="ml-auto text-xs text-muted-foreground">
                  最近答错：{new Date(item.lastWrongAt).toLocaleString("zh-CN")}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-medium">{item.content}</p>
            </button>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>错题详情</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{TYPE_LABELS[selected.type as QuestionType] || selected.type}</Badge>
                <Badge variant="secondary">{selected.bankName}</Badge>
                <Badge variant="soft">{MODE_LABELS[selected.mode] || selected.mode}</Badge>
                <Badge variant="destructive">答错 {selected.wrongCount} 次</Badge>
                {selected.masteredAt ? (
                  <Badge variant="success">已掌握</Badge>
                ) : (
                  <Badge variant="outline">
                    连续答对 {selected.streak}/{masteryStreak}
                  </Badge>
                )}
                {selected.wrongCount >= 3 && selected.mode !== "mock" && <Badge variant="warning">高频错题</Badge>}
              </div>
              <div className="whitespace-pre-wrap text-sm font-medium leading-7">{selected.content}</div>
              {options.length > 0 && (
                <div className="space-y-1.5">
                  {options.map((option) => (
                    <div key={option.key} className="rounded-md border px-3 py-2 text-sm">
                      {option.key}. {option.text}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1 rounded-lg bg-muted/60 p-3 text-sm">
                <p>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">正确答案：</span>
                  {formatAnswerValue(selected.type, answer, options)}
                </p>
                {selected.analysis && (
                  <p className="whitespace-pre-wrap text-muted-foreground">
                    <span className="font-medium text-foreground">解析：</span>
                    {selected.analysis}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSelected(null)}>
                  关闭
                </Button>
                <Button variant="destructive" onClick={() => void remove([selected.id])} disabled={loading}>
                  <Trash2 /> 从错题本移除
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空错题本？</AlertDialogTitle>
            <AlertDialogDescription>此操作会删除你全部错题记录，且不可恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove([], true)}>确认清空</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
