"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Flag,
  Maximize,
  Minimize,
  Send,
  Star,
  Timer,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDuration, isTypingTarget } from "@/lib/utils";
import { isQuestionAnswered } from "@/lib/question";
import { apiRequest, toggleFavorite } from "@/lib/client";
import type { QuestionDTO } from "@/lib/types";
import { QuestionView, displayOptionsOf } from "@/components/question-view";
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

export function MockRunner({
  attemptId,
  questions,
  initialAnswers,
  endTime,
  allowEarlySubmit,
  showCard,
  antiCheat,
}: {
  attemptId: string;
  questions: QuestionDTO[];
  initialAnswers: Record<string, unknown>;
  endTime: number;
  allowEarlySubmit: boolean;
  showCard?: boolean;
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
  const [reportId, setReportId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [cardOpen, setCardOpen] = useState(showCard !== false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const submittedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => {});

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
      const result = await apiRequest(`/api/practice/attempts/${attemptId}/submit`, {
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
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      router.push(`/practice/result/${attemptId}`);
      router.refresh();
    },
    [answers, attemptId, router]
  );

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

  const shortcutQuestion = questions[current];
  shortcutRef.current = (event) => {
    if (submitOpen || reportId || submitting) return;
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

  function updateAnswer(questionId: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void apiRequest(`/api/practice/attempts/${attemptId}`, {
        method: "PATCH",
        body: JSON.stringify({ answers: { [questionId]: value } }),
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
      toast.error("当前浏览器不支持全屏，请使用 F11 手动进入全屏");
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
          <Badge variant="soft">模拟考试</Badge>
          <div className={cn("flex items-center gap-1.5 text-sm font-semibold tabular-nums", timeLow && "text-destructive")}>
            <Timer className="h-4 w-4" />
            剩余 {formatDuration(remaining)}
          </div>
          <div className="text-sm text-muted-foreground">
            已答 {answeredCount}/{questions.length}
          </div>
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

        <aside className={cn("rounded-xl border bg-card p-4", cardOpen ? "block" : "hidden lg:block")}>
          <p className="mb-3 text-sm font-semibold">答题卡</p>
          <AnswerCard
            questions={questions}
            answers={answers}
            marked={marked}
            current={current}
            onJump={(index) => {
              goTo(index);
              if (window.innerWidth < 1024) setCardOpen(false);
            }}
          />
        </aside>
      </div>

      <AlertDialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认交卷？</AlertDialogTitle>
            <AlertDialogDescription>
              已答 {answeredCount} 道，未答 {unanswered} 道。交卷后不可修改答案。
              {!allowEarlySubmit && remaining > 0 && " 本场考试不允许提前交卷。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续答题</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!allowEarlySubmit && remaining > 0) {
                  toast.error("本场模拟考试不允许提前交卷");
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
