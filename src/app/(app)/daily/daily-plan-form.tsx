"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, Flame, Play, Save } from "lucide-react";
import { QUESTION_TYPES, TYPE_LABELS } from "@/lib/constants";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function DailyPlanForm({
  plan,
  banks,
  today,
  streak,
  dueCount,
}: {
  plan: { bankIds: string[]; types: string[]; count: number; enabled: boolean };
  banks: Array<{ id: string; name: string }>;
  today: { questionCount: number; answeredCount: number; correctCount: number } | null;
  streak: number;
  dueCount: number;
}) {
  const router = useRouter();
  const [bankIds, setBankIds] = useState<string[]>(plan.bankIds);
  const [types, setTypes] = useState<string[]>(plan.types);
  const [count, setCount] = useState(plan.count);
  const [enabled, setEnabled] = useState(plan.enabled);
  const [saving, setSaving] = useState(false);
  const [starting, setStarting] = useState(false);

  function toggle(list: string[], value: string) {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  async function save() {
    setSaving(true);
    const result = await apiRequest("/api/daily/plan", {
      method: "PUT",
      body: JSON.stringify({ bankIds, types, count, enabled }),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("学习计划已保存");
    router.refresh();
  }

  async function start() {
    setStarting(true);
    const result = await apiRequest<{ attemptId: string; count: number }>("/api/daily/start", {
      method: "POST",
    });
    setStarting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    router.push(`/practice/session/${result.data.attemptId}`);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle>学习计划</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium">练习题库</p>
            {banks.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无可访问的题库</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {banks.map((bank) => (
                  <label
                    key={bank.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-accent/40"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={bankIds.includes(bank.id)}
                      onChange={() => setBankIds((prev) => toggle(prev, bank.id))}
                    />
                    <span className="truncate">{bank.name}</span>
                  </label>
                ))}
              </div>
            )}
            <p className="mt-1.5 text-xs text-muted-foreground">不勾选则使用全部已授权题库</p>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">题型</p>
            <div className="flex flex-wrap gap-2">
              {QUESTION_TYPES.map((type) => (
                <label
                  key={type}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-accent/40"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={types.includes(type)}
                    onChange={() => setTypes((prev) => toggle(prev, type))}
                  />
                  {TYPE_LABELS[type]}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">不勾选则包含全部题型</p>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className="mb-2 text-sm font-medium">每日题量</p>
              <Input
                type="number"
                min={1}
                max={100}
                className="w-32"
                value={count}
                onChange={(event) => setCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={enabled}
                onChange={(event) => setEnabled(event.target.checked)}
              />
              启用每日一练
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void save()} disabled={saving}>
              <Save /> 保存计划
            </Button>
            <Button onClick={() => void start()} disabled={starting || !enabled}>
              <Play /> 开始今日练习
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flame className="h-4 w-4 text-orange-500" /> 连续打卡
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">
              {streak} <span className="text-sm font-normal text-muted-foreground">天</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">完成任意一次每日一练即计为当天打卡</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarCheck className="h-4 w-4 text-primary" /> 今日状态
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {today ? (
              <>
                <Badge variant="success">已完成打卡</Badge>
                <p className="text-muted-foreground">
                  共 {today.questionCount} 题，作答 {today.answeredCount} 题，答对 {today.correctCount} 题
                </p>
              </>
            ) : (
              <>
                <Badge variant="warning">今日未打卡</Badge>
                <p className="text-muted-foreground">完成一次每日一练即可保持连续打卡</p>
              </>
            )}
            <p className="text-xs text-muted-foreground">待复习错题：{dueCount} 道（优先进入每日一练）</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
