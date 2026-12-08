"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Flag,
  ListChecks,
  Maximize,
  Minimize,
  Send,
  Star,
  Timer,
  X,
} from "lucide-react";
import { cn, formatDuration, isTypingTarget } from "@/lib/utils";
import { isQuestionAnswered } from "@/lib/question";
import { apiRequest, toggleFavorite } from "@/lib/client";
import type { QuestionDTO } from "@/lib/types";
import { QuestionView, displayOptionsOf } from "@/components/question-view";
import { Sheet, SheetClose, SheetContent } from "@/components/ui/dialog";
import { AnswerCard } from "@/components/answer-card";
import { ReportDialog } from "@/components/report-dialog";
import { useExamFocusMode } from "@/components/exam-focus";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/tabs";

const AUTO_ADVANCE_KEY = "quizforge.exam.autoAdvance";

/** 多选题最后一次选择后自动切换下一题的等待时间（毫秒） */
const MULTIPLE_ADVANCE_DELAY = 5000;

export function ExamRunner({
  examId,
  examTitle,
  questions,
  initialAnswers,
  endTime,
  allowEarlySubmit,
  antiCheat,
}: {
  examId: string;
  examTitle: string;
  questions: QuestionDTO[];
  initialAnswers: Record<string, unknown>;
  endTime: number;
  allowEarlySubmit: boolean;
  antiCheat: boolean;
}) {
  const router = useRouter();
  useExamFocusMode(antiCheat);
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [favorites, setFavorites] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(questions.map((question) => [question.id, !!question.favorite]))
  );
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.round((endTime - Date.now()) / 1000)));
  const [submitting, setSubmitting] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [switchCount, setSwitchCount] = useState(0);
  const [reportId, setReportId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const submittedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSwitchRef = useRef(0);
  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => {});
  const storageKey = `quizforge.exam.${examId}.answers`;

  const answeredCount = useMemo(
    () => questions.filter((question) => isQuestionAnswered(question.type, answers[question.id])).length,
    [questions, answers]
  );

  const doSubmit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      clearAdvanceTimer();
      submittedRef.current = true;
      setSubmitting(true);
      const result = await apiRequest(`/api/exams/${examId}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers }),
      });
      if (!result.ok) {
        submittedRef.current = false;
        setSubmitting(false);
        toast.error(result.error);
        return;
      }
      toast.success(auto ? "考试时间到，已自动交卷" : "交卷成功");
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // 忽略本地存储清理失败
      }
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      router.push(`/exams/${examId}/result`);
      router.refresh();
    },
    [answers, examId, router, storageKey]
  );

  // 断线/刷新续考：把本机暂存但服务端缺失的答案合并回来
  useEffect(() => {
    let local: Record<string, unknown> | null = null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      local = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      local = null;
    }
    if (!local) return;
    const missing: Record<string, unknown> = {};
    for (const question of questions) {
      const remote = initialAnswers[question.id];
      if (!isQuestionAnswered(question.type, remote) && isQuestionAnswered(question.type, local[question.id])) {
        missing[question.id] = local[question.id];
      }
    }
    if (Object.keys(missing).length === 0) return;
    const merged = { ...initialAnswers, ...missing };
    setAnswers(merged);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(merged));
    } catch {
      // 本地存储不可用时不影响答题
    }
    void apiRequest(`/api/exams/${examId}/answer`, {
      method: "PATCH",
      body: JSON.stringify({ answers: missing }),
    });
  }, [examId, initialAnswers, questions, storageKey]);

  // 考试行为记录：切屏、离开页面、退出全屏、断网
  useEffect(() => {
    const report = (type: string, detail = "") => {
      if (submittedRef.current) return;
      void apiRequest(`/api/exams/${examId}/events`, {
        method: "POST",
        body: JSON.stringify({ type, detail }),
      });
    };
    const countSwitch = () => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastSwitchRef.current < 1500) return;
      lastSwitchRef.current = now;
      setSwitchCount((value) => value + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        report("hidden");
        countSwitch();
      } else {
        report("visible");
      }
    };
    const onBlur = () => {
      if (document.visibilityState === "visible") {
        report("blur");
        countSwitch();
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        report("fullscreen_exit");
        countSwitch();
      }
    };
    const onOffline = () => report("offline");
    const onOnline = () => report("online");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [examId]);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.max(0, Math.round((endTime - Date.now()) / 1000));
      setRemaining(next);
      if (next <= 0) void doSubmit(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [endTime, doSubmit]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    onChange();
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    setFullscreenSupported(!!document.fullscreenEnabled);
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!submittedRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  useEffect(() => {
    try {
      setAutoAdvance(window.localStorage.getItem(AUTO_ADVANCE_KEY) !== "0");
    } catch {
      // 本地存储不可用时使用默认值
    }
  }, []);

  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    },
    []
  );

  function clearAdvanceTimer() {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
  }

  function toggleAutoAdvance(value: boolean) {
    setAutoAdvance(value);
    try {
      window.localStorage.setItem(AUTO_ADVANCE_KEY, value ? "1" : "0");
    } catch {
      // 本地存储不可用时仅在本次生效
    }
    if (!value) clearAdvanceTimer();
  }

  function goTo(index: number) {
    clearAdvanceTimer();
    const target = Math.max(0, Math.min(questions.length - 1, index));
    setDirection(target > current ? "next" : target < current ? "prev" : direction);
    setCurrent(target);
  }

  function updateAnswer(questionId: string, value: unknown) {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // 本地存储不可用时不影响答题
      }
      return next;
    });
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = setTimeout(() => {
      void apiRequest(`/api/exams/${examId}/answer`, {
        method: "PATCH",
        body: JSON.stringify({ answers: { [questionId]: value } }),
      }).then((result) => {
        if (result.ok) {
          setSaveState("saved");
          setLastSavedAt(Date.now());
        } else {
          setSaveState("error");
        }
      });
    }, 700);

    clearAdvanceTimer();
    const target = questions[current];
    if (!autoAdvance || !target || target.id !== questionId) return;
    if (!isQuestionAnswered(target.type, value)) return;
    if (target.type === "single" || target.type === "judge") {
      advanceTimer.current = setTimeout(() => {
        advanceTimer.current = null;
        setDirection("next");
        setCurrent((prev) => Math.min(questions.length - 1, prev + 1));
      }, 300);
    } else if (target.type === "multiple") {
      advanceTimer.current = setTimeout(() => {
        advanceTimer.current = null;
        setDirection("next");
        setCurrent((prev) => Math.min(questions.length - 1, prev + 1));
      }, MULTIPLE_ADVANCE_DELAY);
    }
  }

  const shortcutQuestion = questions[current];
  shortcutRef.current = (event) => {
    if (submitOpen || reportId || cardOpen || submitting) return;
    if (event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target)) return;

    if (event.key === "Enter") {
      if (event.target instanceof HTMLElement && event.target.closest("button, a, [role='button']")) return;
      if (current < questions.length - 1) {
        event.preventDefault();
        goTo(current + 1);
      }
      return;
    }

    if (!shortcutQuestion) return;
    const optionIndex = Number(event.key) - 1;
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) return;

    if (shortcutQuestion.type === "single") {
      const option = displayOptionsOf(shortcutQuestion)[optionIndex];
      if (!option) return;
      event.preventDefault();
      updateAnswer(shortcutQuestion.id, option.key);
    } else if (shortcutQuestion.type === "multiple") {
      const option = displayOptionsOf(shortcutQuestion)[optionIndex];
      if (!option) return;
      event.preventDefault();
      const value = answers[shortcutQuestion.id];
      const selected = Array.isArray(value) ? (value as string[]) : [];
      updateAnswer(
        shortcutQuestion.id,
        selected.includes(option.key)
          ? selected.filter((item) => item !== option.key)
          : [...selected, option.key]
      );
    } else if (shortcutQuestion.type === "judge" && optionIndex < 2) {
      event.preventDefault();
      updateAnswer(shortcutQuestion.id, optionIndex === 0 ? "true" : "false");
    }
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  async function favorite(questionId: string) {
    const result = await toggleFavorite(questionId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setFavorites((prev) => ({ ...prev, [questionId]: result.data.favorite }));
    toast.success(result.data.favorite ? "已收藏" : "已取消收藏");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      toast.error("当前浏览器不支持自动全屏，请使用 F11 手动进入全屏");
    }
  }

  const question = questions[current];
  const unanswered = questions.length - answeredCount;
  const timeLow = remaining <= 300;

  return (
    <div className="min-h-[80vh]">
      <div
        className={cn(
          "sticky z-10 -mx-4 mb-4 border-b bg-background/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8",
          antiCheat ? "top-0" : "top-16"
        )}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="soft">正式考试</Badge>
          <span className="max-w-48 truncate text-sm font-medium">{examTitle}</span>
          <div className={cn("flex items-center gap-1.5 text-sm font-semibold tabular-nums", timeLow && "text-destructive")}>
            <Timer className="h-4 w-4" />
            剩余 {formatDuration(remaining)}
          </div>
          <div className="text-sm text-muted-foreground">
            已答 {answeredCount}/{questions.length}
          </div>
          {saveState !== "idle" && (
            <span
              className={cn(
                "hidden text-xs sm:inline",
                saveState === "error" ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {saveState === "saving"
                ? "保存中…"
                : saveState === "saved"
                  ? `已自动保存 ${new Date(lastSavedAt || Date.now()).toLocaleTimeString("zh-CN", { hour12: false })}`
                  : "保存失败，请检查网络"}
            </span>
          )}
          {switchCount > 0 && <Badge variant="warning">切屏 {switchCount} 次</Badge>}
          <span className="hidden text-xs text-muted-foreground xl:inline">1-4 选项 · Enter 下一题</span>
          <label className="hidden cursor-pointer items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <Switch checked={autoAdvance} onCheckedChange={toggleAutoAdvance} />
            答题后自动切换
          </label>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setCardOpen((value) => !value)} className="lg:hidden">
              <ListChecks /> 答题卡
            </Button>
            <Button variant="outline" size="iconSm" onClick={() => void toggleFullscreen()} title="全屏">
              {isFullscreen ? <Minimize /> : <Maximize />}
            </Button>
            <Button size="sm" onClick={() => setSubmitOpen(true)} disabled={submitting}>
              <Send /> 交卷
            </Button>
          </div>
        </div>
      </div>

      {fullscreenSupported && !isFullscreen && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm">
          <span className="text-amber-700 dark:text-amber-300">当前未处于全屏状态，建议全屏作答以保持专注</span>
          <Button variant="outline" size="sm" onClick={() => void toggleFullscreen()}>
            <Maximize /> 进入全屏
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div>
          {question && (
            <div
              key={question.id}
              className={
                direction === "prev"
                  ? "motion-safe:animate-question-in-prev"
                  : direction === "next"
                    ? "motion-safe:animate-question-in-next"
                    : ""
              }
            >
              <QuestionView
                question={{ ...question, favorite: favorites[question.id] }}
                index={current}
                total={questions.length}
                value={answers[question.id]}
                onChange={(value) => updateAnswer(question.id, value)}
                marked={marked[question.id]}
                onToggleMark={() => setMarked((prev) => ({ ...prev, [question.id]: !prev[question.id] }))}
                onToggleFavorite={() => void favorite(question.id)}
                onReport={() => setReportId(question.id)}
                showWrongCount={false}
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" onClick={() => goTo(current - 1)} disabled={current === 0}>
              <ArrowLeft /> 上一题
            </Button>
            <Button
              variant={marked[question?.id] ? "default" : "secondary"}
              onClick={() => setMarked((prev) => ({ ...prev, [question.id]: !prev[question.id] }))}
            >
              <Bookmark className={cn(marked[question?.id] && "fill-current")} />
              {marked[question?.id] ? "取消标记" : "标记本题"}
            </Button>
            <Button
              onClick={() => goTo(current + 1)}
              disabled={current >= questions.length - 1}
            >
              下一题 <ArrowRight />
            </Button>
          </div>
        </div>

        <aside className="hidden rounded-xl border bg-card p-4 lg:block">
          <p className="mb-3 text-sm font-semibold">答题卡</p>
          <AnswerCard
            questions={questions}
            answers={answers}
            marked={marked}
            current={current}
            onJump={(index) => goTo(index)}
          />
        </aside>
      </div>

      <Sheet open={cardOpen} onOpenChange={setCardOpen}>
        <SheetContent side="right" className="w-[85vw] max-w-sm overflow-y-auto p-5 lg:hidden">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-base font-semibold">答题卡</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                已答 {answeredCount}/{questions.length}，点击题号跳转
              </p>
            </div>
            <SheetClose asChild>
              <Button variant="ghost" size="iconSm" aria-label="关闭答题卡">
                <X />
              </Button>
            </SheetClose>
          </div>
          <AnswerCard
            questions={questions}
            answers={answers}
            marked={marked}
            current={current}
            onJump={(index) => {
              goTo(index);
              setCardOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>

      <AlertDialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认交卷？</AlertDialogTitle>
            <AlertDialogDescription>
              已答 {answeredCount} 道，未答 {unanswered} 道。正式考试交卷后不可修改。
              {!allowEarlySubmit && remaining > 0 && " 本场考试不允许提前交卷。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续答题</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!allowEarlySubmit && remaining > 0) {
                  toast.error("本场考试不允许提前交卷");
                  return;
                }
                void doSubmit(false);
              }}
            >
              确认交卷
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ReportDialog questionId={reportId} open={!!reportId} onOpenChange={(open) => !open && setReportId(null)} />
    </div>
  );
}
