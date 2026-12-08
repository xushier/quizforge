"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Play, ShieldCheck, Shuffle } from "lucide-react";
import { apiRequest } from "@/lib/client";
import {
  QUESTION_TYPES,
  TYPE_LABELS,
  DIFFICULTY_LABELS,
  DEFAULT_SECTION_SCORES,
  allocateSectionsByTotalScore,
  type QuestionType,
} from "@/lib/constants";
import type { ExamSection } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input, Label, Switch } from "@/components/ui/form";
import { Badge, PageHeader } from "@/components/ui/misc";

interface BankOption {
  id: string;
  name: string;
  counts: Record<string, number>;
}

export function MockConfigForm({
  banks,
  preselect,
  defaultShuffleOptions,
}: {
  banks: BankOption[];
  preselect: string[];
  defaultShuffleOptions: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(
    preselect.length > 0 ? preselect : banks.length === 1 ? [banks[0].id] : []
  );
  const [sections, setSections] = useState<Record<string, { count: number; score: number }>>(
    Object.fromEntries(
      QUESTION_TYPES.map((type) => [type, { count: 0, score: DEFAULT_SECTION_SCORES[type] }])
    )
  );
  const [targetTotal, setTargetTotal] = useState(100);
  const [duration, setDuration] = useState(60);
  const [allowEarlySubmit, setAllowEarlySubmit] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(defaultShuffleOptions);
  const [antiCheat, setAntiCheat] = useState(false);
  const [loading, setLoading] = useState(false);

  const available = useMemo(() => {
    const map: Record<string, number> = {};
    for (const type of QUESTION_TYPES) {
      map[type] = banks
        .filter((bank) => selected.includes(bank.id))
        .reduce((sum, bank) => sum + (bank.counts[type] || 0), 0);
    }
    return map;
  }, [banks, selected]);

  // 所选题库或目标总分变化时，自动分配各题型数量与分值
  useEffect(() => {
    setSections(allocateSectionsByTotalScore(available, targetTotal));
  }, [available, targetTotal]);

  const totalScore = useMemo(
    () =>
      QUESTION_TYPES.reduce(
        (sum, type) => sum + Math.max(0, sections[type]?.count || 0) * Math.max(0, sections[type]?.score || 0),
        0
      ),
    [sections]
  );

  const totalCount = QUESTION_TYPES.reduce((sum, type) => sum + (sections[type]?.count || 0), 0);

  function updateSection(type: QuestionType, key: "count" | "score", value: number) {
    const next =
      key === "score"
        ? Math.max(0, Math.round((value || 0) * 2) / 2)
        : Math.max(0, Math.trunc(value || 0));
    setSections((prev) => ({
      ...prev,
      [type]: { ...prev[type], [key]: next },
    }));
  }

  function toggleBank(bankId: string) {
    setSelected((prev) => (prev.includes(bankId) ? prev.filter((id) => id !== bankId) : [...prev, bankId]));
  }

  async function start() {
    if (selected.length === 0) {
      toast.error("请至少选择一个题库");
      return;
    }
    if (totalCount === 0) {
      toast.error("请至少配置一种题型的数量");
      return;
    }
    for (const type of QUESTION_TYPES) {
      const count = sections[type]?.count || 0;
      if (count > (available[type] || 0)) {
        toast.error(`${TYPE_LABELS[type]}数量超过可用题目数（${available[type] || 0} 道）`);
        return;
      }
    }

    const payloadSections: ExamSection[] = QUESTION_TYPES.filter((type) => (sections[type]?.count || 0) > 0).map(
      (type) => ({
        type,
        count: sections[type].count,
        score: sections[type].score,
      })
    );

    // 在用户手势中进入全屏，保证浏览器允许自动全屏
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }

    setLoading(true);
    const result = await apiRequest<{ attemptId: string }>("/api/practice/attempts", {
      method: "POST",
      body: JSON.stringify({
        mode: "mock",
        bankIds: selected,
        sections: payloadSections,
        duration,
        allowEarlySubmit,
        shuffleOptions,
        antiCheat,
      }),
    });
    setLoading(false);
    if (!result.ok) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      toast.error(result.error);
      return;
    }
    router.push(`/practice/session/${result.data.attemptId}`);
  }

  if (banks.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          暂无可练习的题库，请联系管理员开放权限。
        </CardContent>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="模拟考试"
        description="自由组合题库与题型，体验与正式考试一致的流程"
        actions={
          <Button variant="outline" asChild>
            <Link href="/banks">
              <ArrowLeft /> 返回题库
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>选择题库（可多选）</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {banks.map((bank) => {
                const checked = selected.includes(bank.id);
                const total = Object.values(bank.counts).reduce((sum, value) => sum + value, 0);
                return (
                  <label
                    key={bank.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors ${
                      checked ? "border-primary bg-primary/5" : "hover:bg-accent/50"
                    }`}
                  >
                    <Checkbox checked={checked} onCheckedChange={() => toggleBank(bank.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{bank.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {QUESTION_TYPES.filter((type) => bank.counts[type])
                          .map((type) => `${TYPE_LABELS[type]} ${bank.counts[type]}`)
                          .join(" · ") || "暂无题目"}
                      </span>
                    </span>
                    <Badge variant="outline">{total} 题</Badge>
                  </label>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>题型与分值</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                已按目标总分自动分配数量与分值（分值最小 0.5 分，题量不超过可用题目），可手动调整。
              </p>
              {QUESTION_TYPES.map((type) => (
                <div key={type} className="rounded-lg border p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">{TYPE_LABELS[type]}</span>
                    <span className="text-xs text-muted-foreground">可用 {available[type] || 0} 道</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="mb-1 block text-xs text-muted-foreground">数量</Label>
                      <Input
                        type="number"
                        min={0}
                        max={available[type] || 0}
                        value={sections[type]?.count ?? 0}
                        onChange={(event) => updateSection(type, "count", Number(event.target.value))}
                      />
                    </div>
                    <div>
                      <Label className="mb-1 block text-xs text-muted-foreground">每题分值</Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.5"
                        value={sections[type]?.score ?? 0}
                        onChange={(event) => updateSection(type, "score", Number(event.target.value))}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>考试设置</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="mb-1 block">目标总分</Label>
                <Input
                  type="number"
                  min={0.5}
                  step="0.5"
                  value={targetTotal}
                  onChange={(event) => setTargetTotal(Math.max(0.5, Number(event.target.value) || 0.5))}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  选择题库并设置总分后，自动计算各题型数量与每题分值
                </p>
              </div>
              <div>
                <Label className="mb-1 block">考试时长（分钟）</Label>
                <Input
                  type="number"
                  min={1}
                  value={duration}
                  onChange={(event) => setDuration(Math.max(1, Number(event.target.value)))}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">允许提前交卷</p>
                  <p className="text-xs text-muted-foreground">关闭后必须等到倒计时结束</p>
                </div>
                <Switch checked={allowEarlySubmit} onCheckedChange={setAllowEarlySubmit} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <Shuffle className="h-3.5 w-3.5" /> 选项乱序
                  </p>
                  <p className="text-xs text-muted-foreground">选择题选项顺序随机</p>
                </div>
                <Switch checked={shuffleOptions} onCheckedChange={setShuffleOptions} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <ShieldCheck className="h-3.5 w-3.5" /> 防作弊模式
                  </p>
                  <p className="text-xs text-muted-foreground">开启后全屏并隐藏导航；关闭则保留导航并自动折叠侧边栏</p>
                </div>
                <Switch checked={antiCheat} onCheckedChange={setAntiCheat} />
              </div>
              <div className="space-y-1 rounded-lg bg-muted/60 p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">题目总数</span>
                  <span className="font-medium">{totalCount} 道</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">当前总分</span>
                  <span className="text-lg font-semibold tabular-nums text-primary">{totalScore} 分</span>
                </div>
                {Math.abs(totalScore - targetTotal) > 0.001 && (
                  <p className="pt-1 text-xs text-amber-600 dark:text-amber-400">
                    当前合计与目标总分（{targetTotal} 分）不一致，可修改目标总分或手动调整题量/分值
                  </p>
                )}
                <p className="pt-1 text-xs text-muted-foreground">
                  {DIFFICULTY_LABELS[1]}题目建议分值较低，问答题可设置较高分值
                </p>
              </div>
              <Button className="w-full" onClick={() => void start()} disabled={loading}>
                <Play /> {loading ? "正在组卷…" : "开始模拟考试"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
