"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play, Shuffle } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { QUESTION_TYPES, TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input, Label, Select, Switch } from "@/components/ui/form";

export function PracticeConfigForm({
  bankId,
  defaultCount,
  defaultShuffleQuestions,
  defaultShuffleOptions,
  defaultInstantFeedback,
  initialMode,
  typeCounts,
}: {
  bankId: string;
  defaultCount: number;
  defaultShuffleQuestions: boolean;
  defaultShuffleOptions: boolean;
  defaultInstantFeedback: boolean;
  initialMode: "practice" | "recite";
  typeCounts: Record<string, number>;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"practice" | "recite">(initialMode);
  const [shuffleQuestions, setShuffleQuestions] = useState(defaultShuffleQuestions);
  const [instantFeedback, setInstantFeedback] = useState(defaultInstantFeedback);
  const [types, setTypes] = useState<QuestionType[]>(() =>
    QUESTION_TYPES.filter((type) => (typeCounts[type] || 0) > 0)
  );
  const [limit, setLimit] = useState(Math.max(1, defaultCount));
  const [shuffleOptions, setShuffleOptions] = useState(defaultShuffleOptions);
  const [loading, setLoading] = useState(false);

  const availableCount = useMemo(
    () => types.reduce((sum, type) => sum + (typeCounts[type] || 0), 0),
    [types, typeCounts]
  );

  useEffect(() => {
    setLimit((prev) => Math.max(1, Math.min(prev || 1, Math.max(1, availableCount))));
  }, [availableCount]);

  function toggleType(type: QuestionType) {
    setTypes((prev) => (prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]));
  }

  async function start() {
    if (types.length === 0) {
      toast.error("请至少选择一种题型");
      return;
    }
    setLoading(true);
    const result = await apiRequest<{ attemptId: string }>("/api/practice/attempts", {
      method: "POST",
      body: JSON.stringify({
        mode,
        bankIds: [bankId],
        shuffleQuestions,
        types,
        limit: Math.max(1, Math.min(availableCount, Number(limit) || availableCount)),
        shuffleOptions,
        instantFeedback,
      }),
    });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    router.push(`/practice/session/${result.data.attemptId}`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>练习设置</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <Label>练习模式</Label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: "practice", title: "普通模式", desc: "可逐题检查，支持答完立即出结果" },
              { value: "recite", title: "背题模式", desc: "答案与解析直接展示" },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setMode(item.value as "practice" | "recite")}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  mode === item.value ? "border-primary bg-primary/5" : "hover:bg-accent/60"
                }`}
              >
                <p className="text-sm font-medium">{item.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>练习题型</Label>
          <div className="grid grid-cols-2 gap-2">
            {QUESTION_TYPES.map((type) => {
              const count = typeCounts[type] || 0;
              const checked = types.includes(type);
              return (
                <label
                  key={type}
                  className={`flex items-center gap-2 rounded-lg border p-2.5 text-sm transition-colors ${
                    count === 0
                      ? "cursor-not-allowed opacity-50"
                      : checked
                        ? "cursor-pointer border-primary bg-primary/5"
                        : "cursor-pointer hover:bg-accent/60"
                  }`}
                >
                  <Checkbox
                    checked={checked}
                    disabled={count === 0}
                    onCheckedChange={() => toggleType(type)}
                  />
                  <span className="flex-1">{TYPE_LABELS[type]}</span>
                  <span className="text-xs text-muted-foreground">{count}</span>
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">仅抽取所选题型的题目，未选择则不参与练习</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="limit">题目数量（最多 {availableCount} 道）</Label>
          <Input
            id="limit"
            type="number"
            min={1}
            max={availableCount}
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value))}
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">题目乱序</p>
            <p className="text-xs text-muted-foreground">开启后题型混合随机，每次顺序不同</p>
          </div>
          <Switch checked={shuffleQuestions} onCheckedChange={setShuffleQuestions} />
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Shuffle className="h-3.5 w-3.5" /> 选项乱序
            </p>
            <p className="text-xs text-muted-foreground">选择题选项顺序随机打乱</p>
          </div>
          <Switch checked={shuffleOptions} onCheckedChange={setShuffleOptions} />
        </div>

        {mode === "practice" && (
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">答完立即显示结果</p>
              <p className="text-xs text-muted-foreground">
                每题作答后自动判题并展示答案与解析；开启后不再自动切换下一题
              </p>
            </div>
            <Switch checked={instantFeedback} onCheckedChange={setInstantFeedback} />
          </div>
        )}

        <div className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          {shuffleQuestions
            ? "乱序模式：所有题型混合随机排列"
            : "正常模式：按单选 → 多选 → 判断 → 填空 → 问答的顺序排列"}
        </div>

        <Button className="w-full" onClick={() => void start()} disabled={loading}>
          <Play /> {loading ? "正在组卷…" : "开始练习"}
        </Button>
      </CardContent>
    </Card>
  );
}
