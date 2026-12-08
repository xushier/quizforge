"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, Loader2, ShieldCheck } from "lucide-react";
import {
  QUESTION_TYPES,
  TYPE_LABELS,
  DEFAULT_SECTION_SCORES,
  allocateSectionsByTotalScore,
  type QuestionType,
} from "@/lib/constants";
import type { ExamSection } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Switch, Textarea } from "@/components/ui/form";
import { DateTimePicker } from "@/components/ui/date-picker";
import { Badge } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/form";

interface BankOption {
  id: string;
  name: string;
  counts: Record<string, number>;
}

interface GroupOption {
  id: string;
  name: string;
  userCount: number;
}

interface UserOption {
  id: string;
  displayName: string;
  username: string;
  groupName: string | null;
  groupId: string | null;
}

const EMPTY_BANKS: BankOption[] = [];
const EMPTY_GROUPS: GroupOption[] = [];
const EMPTY_USERS: UserOption[] = [];

type OptionsState = "idle" | "loading" | "ready" | "error";

interface ExamOptions {
  banks: BankOption[];
  groups: GroupOption[];
  users: UserOption[];
}

export function CreateExamDialog() {
  const router = useRouter();
  const [options, setOptions] = useState<ExamOptions | null>(null);
  const [optionsState, setOptionsState] = useState<OptionsState>("idle");
  const [optionsError, setOptionsError] = useState("");
  const banks = options?.banks ?? EMPTY_BANKS;
  const groups = options?.groups ?? EMPTY_GROUPS;
  const users = options?.users ?? EMPTY_USERS;
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [bankIds, setBankIds] = useState<string[]>([]);
  const [sections, setSections] = useState<Record<string, { count: number; score: number }>>(
    Object.fromEntries(
      QUESTION_TYPES.map((type) => [type, { count: 0, score: DEFAULT_SECTION_SCORES[type] }])
    )
  );
  const [targetTotal, setTargetTotal] = useState(100);
  const [duration, setDuration] = useState(60);
  const [allowEarlySubmit, setAllowEarlySubmit] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [antiCheat, setAntiCheat] = useState(true);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [userIds, setUserIds] = useState<string[]>([]);
  const [userKeyword, setUserKeyword] = useState("");
  const [loading, setLoading] = useState(false);

  // 打开弹层时按需加载题库、分组与用户，避免考试列表页首屏全量查询。
  useEffect(() => {
    if (!open || optionsState !== "idle") return;
    setOptionsState("loading");
    void apiRequest<ExamOptions>("/api/admin/exams/options").then((result) => {
      if (result.ok) {
        setOptions(result.data);
        setOptionsState("ready");
      } else {
        setOptionsError(result.error);
        setOptionsState("error");
      }
    });
  }, [open, optionsState]);

  const available = useMemo(() => {
    const map: Record<string, number> = {};
    for (const type of QUESTION_TYPES) {
      map[type] = banks
        .filter((bank) => bankIds.includes(bank.id))
        .reduce((sum, bank) => sum + (bank.counts[type] || 0), 0);
    }
    return map;
  }, [banks, bankIds]);

  // 所选题库或目标总分变化时，自动分配各题型数量与分值
  useEffect(() => {
    setSections(allocateSectionsByTotalScore(available, targetTotal));
  }, [available, targetTotal]);

  const totalScore = QUESTION_TYPES.reduce(
    (sum, type) => sum + Math.max(0, sections[type]?.count || 0) * Math.max(0, sections[type]?.score || 0),
    0
  );
  const totalCount = QUESTION_TYPES.reduce((sum, type) => sum + (sections[type]?.count || 0), 0);

  const coveredUserIds = useMemo(
    () =>
      new Set(
        users
          .filter((user) => user.groupId && groupIds.includes(user.groupId))
          .map((user) => user.id)
      ),
    [users, groupIds]
  );

  const participantCount = new Set([...userIds, ...coveredUserIds]).size;

  function updateSection(type: QuestionType, key: "count" | "score", value: number) {
    const next =
      key === "score"
        ? Math.max(0, Math.round((value || 0) * 2) / 2)
        : Math.max(0, Math.trunc(value || 0));
    setSections((prev) => ({ ...prev, [type]: { ...prev[type], [key]: next } }));
  }

  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  function toggleGroup(id: string) {
    const selecting = !groupIds.includes(id);
    setGroupIds((prev) => toggle(prev, id));
    if (selecting) {
      const memberIds = new Set(
        users.filter((user) => user.groupId === id).map((user) => user.id)
      );
      setUserIds((prev) => prev.filter((userId) => !memberIds.has(userId)));
    }
  }

  async function submit() {
    if (!title.trim()) {
      toast.error("请填写考试名称");
      return;
    }
    if (bankIds.length === 0) {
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
    if (groupIds.length === 0 && userIds.length === 0) {
      toast.error("请至少选择参与的分组或用户");
      return;
    }

    const payloadSections: ExamSection[] = QUESTION_TYPES.filter((type) => (sections[type]?.count || 0) > 0).map(
      (type) => ({ type, count: sections[type].count, score: sections[type].score })
    );

    setLoading(true);
    const result = await apiRequest<{ id: string; questionCount: number; participantCount: number }>(
      "/api/admin/exams",
      {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          bankIds,
          sections: payloadSections,
          duration,
          allowEarlySubmit,
          shuffleOptions,
          antiCheat,
          startAt: startAt ? new Date(startAt).toISOString() : new Date().toISOString(),
          endAt: endAt ? new Date(endAt).toISOString() : null,
          groupIds,
          userIds,
        }),
      }
    );
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`考试已创建，共 ${result.data.questionCount} 道题、${result.data.participantCount} 名考生`);
    setOpen(false);
    router.push(`/admin/exams/${result.data.id}`);
    router.refresh();
  }

  const filteredUsers = users.filter(
    (user) =>
      !userKeyword.trim() ||
      user.displayName.includes(userKeyword.trim()) ||
      user.username.includes(userKeyword.trim())
  );

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CalendarPlus /> 创建考试
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>创建正式考试</DialogTitle>
          </DialogHeader>

          {optionsState === "ready" ? (
            <div className="space-y-6">
            <div className="space-y-3">
              <div>
                <Label className="mb-1 block">考试名称</Label>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：2026 年度财务制度考试" />
              </div>
              <div>
                <Label className="mb-1 block">考试说明（可选）</Label>
                <Textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={2}
                  placeholder="考试范围、注意事项等"
                />
              </div>
            </div>

            <div>
              <Label className="mb-2 block">选择题库（可多选）</Label>
              <div className="grid max-h-48 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                {banks.length === 0 && <p className="text-sm text-muted-foreground">暂无可用题库</p>}
                {banks.map((bank) => (
                  <label key={bank.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={bankIds.includes(bank.id)}
                      onCheckedChange={() => setBankIds((prev) => toggle(prev, bank.id))}
                    />
                    <span className="truncate">{bank.name}</span>
                    <Badge variant="outline" className="ml-auto shrink-0">
                      {Object.values(bank.counts).reduce((sum, value) => sum + value, 0)} 题
                    </Badge>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <Label className="mb-1 block">题型与分值</Label>
              <p className="mb-2 text-xs text-muted-foreground">
                已按目标总分自动分配数量与分值（分值最小 0.5 分，题量不超过可用题目），可手动调整。
              </p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {QUESTION_TYPES.map((type) => (
                  <div key={type} className="rounded-lg border p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium">{TYPE_LABELS[type]}</span>
                      <span className="text-xs text-muted-foreground">可用 {available[type] || 0}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="mb-1 block text-[11px] text-muted-foreground">数量</Label>
                        <Input
                          type="number"
                          min={0}
                          max={available[type] || 0}
                          value={sections[type]?.count ?? 0}
                          onChange={(event) => updateSection(type, "count", Number(event.target.value))}
                        />
                      </div>
                      <div>
                        <Label className="mb-1 block text-[11px] text-muted-foreground">每题分值</Label>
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
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="mb-1 block">考试时长（分钟）</Label>
                <Input
                  type="number"
                  min={1}
                  value={duration}
                  onChange={(event) => setDuration(Math.max(1, Number(event.target.value)))}
                />
              </div>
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
                  选择题库并设置总分后，自动计算各题型数量与分值
                </p>
              </div>
              <div>
                <Label className="mb-1 block">计划开始时间（留空为立即开始）</Label>
                <DateTimePicker value={startAt} onChange={setStartAt} placeholder="立即开始" />
              </div>
              <div>
                <Label className="mb-1 block">最晚入场时间（可选）</Label>
                <DateTimePicker value={endAt} onChange={setEndAt} placeholder="不限" />
              </div>
              <div className="space-y-2">
                <label className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm">允许提前交卷</span>
                  <Switch checked={allowEarlySubmit} onCheckedChange={setAllowEarlySubmit} />
                </label>
                <label className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm">选项乱序</span>
                  <Switch checked={shuffleOptions} onCheckedChange={setShuffleOptions} />
                </label>
                <label className="flex items-center justify-between rounded-lg border p-3">
                  <span className="flex items-center gap-1.5 text-sm">
                    <ShieldCheck className="h-3.5 w-3.5" /> 防作弊模式
                  </span>
                  <Switch checked={antiCheat} onCheckedChange={setAntiCheat} />
                </label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="mb-2 block">参与分组</Label>
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border p-3">
                  {groups.length === 0 && <p className="text-sm text-muted-foreground">暂无分组</p>}
                  {groups.map((group) => (
                    <label key={group.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={groupIds.includes(group.id)}
                        onCheckedChange={() => toggleGroup(group.id)}
                      />
                      <span className="flex-1">{group.name}</span>
                      <span className="text-xs text-muted-foreground">{group.userCount} 人</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <Label className="mb-2 block">单独指定用户</Label>
                <Input
                  className="mb-2"
                  placeholder="搜索姓名或账号"
                  value={userKeyword}
                  onChange={(event) => setUserKeyword(event.target.value)}
                />
                <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border p-3">
                  {filteredUsers.length === 0 && (
                    <p className="text-sm text-muted-foreground">没有匹配的用户</p>
                  )}
                  {filteredUsers.map((user) => {
                    const covered = Boolean(user.groupId && groupIds.includes(user.groupId));
                    return (
                      <label
                        key={user.id}
                        className={
                          covered
                            ? "flex items-center gap-2 text-sm text-muted-foreground"
                            : "flex cursor-pointer items-center gap-2 text-sm"
                        }
                      >
                        <Checkbox
                          checked={covered || userIds.includes(user.id)}
                          disabled={covered}
                          onCheckedChange={() => setUserIds((prev) => toggle(prev, user.id))}
                        />
                        <span className="flex-1 truncate">
                          {user.displayName}
                          <span className="ml-1 text-xs text-muted-foreground">@{user.username}</span>
                        </span>
                        {covered && <span className="shrink-0 text-[11px]">分组已含</span>}
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  已选分组内的用户自动计入考生，无需重复勾选。
                </p>
              </div>
            </div>

            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge variant="soft">题目 {totalCount} 道</Badge>
                <Badge variant={Math.abs(totalScore - targetTotal) > 0.001 ? "warning" : "soft"}>
                  总分 {totalScore} 分
                </Badge>
                <Badge variant="outline">考生约 {participantCount} 人</Badge>
                {Math.abs(totalScore - targetTotal) > 0.001 && (
                  <span className="self-center text-xs text-amber-600 dark:text-amber-400">
                    与目标 {targetTotal} 分不一致
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setOpen(false)}>
                  取消
                </Button>
                <Button onClick={() => void submit()} disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" /> 创建中…
                    </>
                  ) : (
                    "创建并通知考生"
                  )}
                </Button>
              </div>
            </div>
          </div>
          ) : optionsState === "error" ? (
            <div className="space-y-3 py-12 text-center text-sm">
              <p className="text-destructive">{optionsError || "题库与人员数据加载失败"}</p>
              <Button variant="outline" onClick={() => setOptionsState("idle")}>
                重新加载
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> 正在加载题库与人员数据…
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
