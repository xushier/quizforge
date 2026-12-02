"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play, Shuffle } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Switch } from "@/components/ui/form";

export function PracticeConfigForm({
  bankId,
  defaultCount,
  defaultShuffleOptions,
  initialMode,
  maxCount,
}: {
  bankId: string;
  defaultCount: number;
  defaultShuffleOptions: boolean;
  initialMode: "practice" | "recite";
  maxCount: number;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"practice" | "recite">(initialMode);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [limit, setLimit] = useState(Math.min(defaultCount, maxCount));
  const [shuffleOptions, setShuffleOptions] = useState(defaultShuffleOptions);
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    const result = await apiRequest<{ attemptId: string }>("/api/practice/attempts", {
      method: "POST",
      body: JSON.stringify({
        mode,
        bankIds: [bankId],
        shuffleQuestions,
        limit: Math.max(1, Math.min(maxCount, Number(limit) || defaultCount)),
        shuffleOptions,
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
              { value: "practice", title: "普通模式", desc: "不直接显示答案，可逐题检查" },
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
          <Label htmlFor="limit">题目数量（最多 {maxCount} 道）</Label>
          <Input
            id="limit"
            type="number"
            min={1}
            max={maxCount}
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
