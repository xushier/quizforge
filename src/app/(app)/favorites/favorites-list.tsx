"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, Star, Trash2 } from "lucide-react";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { formatAnswerValue } from "@/components/question-view";
import { parseOptions, parseStoredAnswer } from "@/lib/question";
import { toggleFavorite } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface FavoriteItem {
  id: string;
  createdAt: string;
  questionId: string;
  bankId: string;
  bankName: string;
  type: string;
  content: string;
  options: string;
  answer: string;
  analysis: string;
}

export function FavoritesList({ items }: { items: FavoriteItem[] }) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [type, setType] = useState("");
  const [selected, setSelected] = useState<FavoriteItem | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          !removed.has(item.questionId) &&
          (!type || item.type === type) &&
          (!keyword.trim() || item.content.includes(keyword.trim()) || item.bankName.includes(keyword.trim()))
      ),
    [items, keyword, type, removed]
  );

  async function unfavorite(questionId: string) {
    setLoading(true);
    const result = await toggleFavorite(questionId);
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setRemoved((prev) => new Set(prev).add(questionId));
    setSelected(null);
    toast.success("已取消收藏");
    router.refresh();
  }

  const options = selected ? parseOptions(selected.options) : [];
  const answer = selected ? parseStoredAnswer(selected.type, selected.answer) : null;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="搜索题干或题库"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <Select value={type} onChange={(event) => setType(event.target.value)} className="sm:w-40">
          <option value="">全部题型</option>
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Star />}
          title="暂无收藏题目"
          description="在练习或考试中点击星标即可收藏题目"
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className="w-full rounded-xl border bg-card p-4 text-left shadow-1 transition-colors duration-fast hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{TYPE_LABELS[item.type as QuestionType] || item.type}</Badge>
                <Badge variant="secondary">{item.bankName}</Badge>
                <span className="ml-auto flex items-center gap-1 text-xs text-amber-500">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  收藏于 {new Date(item.createdAt).toLocaleDateString("zh-CN")}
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
            <DialogTitle>收藏题目</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{TYPE_LABELS[selected.type as QuestionType] || selected.type}</Badge>
                <Badge variant="secondary">{selected.bankName}</Badge>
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
                <Button variant="destructive" onClick={() => void unfavorite(selected.questionId)} disabled={loading}>
                  <Trash2 /> 取消收藏
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
