"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle2, Flag, Sparkles, Star } from "lucide-react";
import type { AnalysisSource, QuestionDTO } from "@/lib/types";
import { isQuestionAnswered } from "@/lib/question";
import { isTypingTarget } from "@/lib/utils";
import { apiRequest, toggleFavorite } from "@/lib/client";
import { QuestionView, displayOptionsOf } from "@/components/question-view";
import { ReportDialog } from "@/components/report-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { Progress, PageHeader } from "@/components/ui/misc";

const AUTO_ADVANCE_KEY = "quizforge.practice.autoAdvance";

/** 多选题停止作答后自动切换下一题的等待时间（毫秒） */
const MULTIPLE_ADVANCE_DELAY = 5000;

interface GradeResponse {
  correct: boolean;
  ratio: number;
  similarity?: number;
  level?: string;
  correctAnswer: unknown;
  correctAnswerText: string;
  analysis: string;
}

export function PracticeRunner({
  attemptId,
  mode,
  bankName,
  questions: initialQuestions,
  totalQuestions,
  pageSize,
  initialAnswers,
  aiAnalysisEnabled,
  instantFeedback,
}: {
  attemptId: string;
  mode: "recite" | "practice";
  bankName: string;
  questions: QuestionDTO[];
  totalQuestions: number;
  pageSize: number;
  initialAnswers: Record<string, unknown>;
  aiAnalysisEnabled: boolean;
  instantFeedback: boolean;
}) {
  const router = useRouter();
  const [questions, setQuestions] = useState<QuestionDTO[]>(initialQuestions);
  const questionsRef = useRef(initialQuestions);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreRef = useRef(false);
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [grades, setGrades] = useState<Record<string, GradeResponse>>({});
  const [favorites, setFavorites] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(questions.map((question) => [question.id, !!question.favorite]))
  );
  const [reportId, setReportId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [aiAnalyses, setAiAnalyses] = useState<Record<string, string>>({});
  const [aiSources, setAiSources] = useState<Record<string, AnalysisSource[]>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => {});

  useEffect(() => {
    setAutoAdvance(window.localStorage.getItem(AUTO_ADVANCE_KEY) !== "0");
  }, []);

  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    },
    []
  );

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  function clearAdvanceTimer() {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
  }

  function toggleAutoAdvance(value: boolean) {
    setAutoAdvance(value);
    window.localStorage.setItem(AUTO_ADVANCE_KEY, value ? "1" : "0");
    if (!value) clearAdvanceTimer();
  }

  async function loadMore(): Promise<number> {
    if (loadingMoreRef.current || questionsRef.current.length >= totalQuestions) {
      return questionsRef.current.length;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const offset = questionsRef.current.length;
    const result = await apiRequest<{ questions: QuestionDTO[]; total: number }>(
      `/api/practice/attempts/${attemptId}/questions?offset=${offset}&limit=${pageSize}`,
      { method: "GET" }
    );
    loadingMoreRef.current = false;
    setLoadingMore(false);
    if (!result.ok) {
      toast.error(result.error);
      return questionsRef.current.length;
    }
    const existing = new Set(questionsRef.current.map((question) => question.id));
    const fresh = result.data.questions.filter((question) => !existing.has(question.id));
    if (fresh.length === 0) return questionsRef.current.length;
    const next = [...questionsRef.current, ...fresh];
    questionsRef.current = next;
    setQuestions(next);
    setFavorites((prev) => ({
      ...prev,
      ...Object.fromEntries(fresh.map((question) => [question.id, !!question.favorite])),
    }));
    return next.length;
  }

  function goTo(index: number) {
    clearAdvanceTimer();
    const target = Math.max(0, Math.min(totalQuestions - 1, index));
    setDirection(target > current ? "next" : target < current ? "prev" : direction);
    setCurrent(target);
  }

  async function advanceNext() {
    clearAdvanceTimer();
    const next = current + 1;
    if (next >= totalQuestions) return;
    setDirection("next");
    if (next < questionsRef.current.length) {
      setCurrent(next);
      return;
    }
    const loaded = await loadMore();
    if (next < loaded) setCurrent(next);
  }

  const shortcutQuestion = questions[current];
  shortcutRef.current = (event) => {
    if (reportId || submitting || loadingMore) return;
    if (event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target)) return;

    if (event.key === "Enter") {
      // 焦点在按钮/链接上时交给原生回车行为，避免重复触发
      if (event.target instanceof HTMLElement && event.target.closest("button, a, [role='button']")) return;
      if (current < totalQuestions - 1) {
        event.preventDefault();
        void advanceNext();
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
    if (mode !== "practice") return;
    const handler = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mode]);

  const answeredCount = useMemo(
    () => questions.filter((question) => isQuestionAnswered(question.type, answers[question.id])).length,
    [questions, answers]
  );

  async function favorite(questionId: string) {
    const result = await toggleFavorite(questionId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setFavorites((prev) => ({ ...prev, [questionId]: result.data.favorite }));
    toast.success(result.data.favorite ? "已收藏" : "已取消收藏");
  }

  async function loadAnalysis(questionId: string) {
    if (aiLoadingId) return;
    setAiLoadingId(questionId);
    const result = await apiRequest<{ analysis: string; sources?: AnalysisSource[]; cached: boolean; reason?: string }>(
      `/api/questions/${questionId}/analysis`,
      { method: "POST" }
    );
    setAiLoadingId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (!result.data.analysis) {
      toast.info("知识库中没有找到足够依据，无法生成解析");
      return;
    }
    setAiAnalyses((prev) => ({ ...prev, [questionId]: result.data.analysis }));
    setAiSources((prev) => ({ ...prev, [questionId]: result.data.sources || [] }));
  }

  async function check(question: QuestionDTO, valueOverride?: unknown) {
    const answer = valueOverride !== undefined ? valueOverride : answers[question.id] ?? "";
    const result = await apiRequest<GradeResponse>(`/api/practice/attempts/${attemptId}/grade`, {
      method: "POST",
      body: JSON.stringify({ questionId: question.id, answer }),
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setGrades((prev) => ({ ...prev, [question.id]: result.data }));
    setRevealed((prev) => ({ ...prev, [question.id]: true }));
  }

  async function submit() {
    clearAdvanceTimer();
    setSubmitting(true);
    const result = await apiRequest(`/api/practice/attempts/${attemptId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("练习已提交");
    router.push(`/practice/result/${attemptId}`);
    router.refresh();
  }

  function updateAnswer(questionId: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    setGrades((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setRevealed((prev) => ({ ...prev, [questionId]: false }));

    clearAdvanceTimer();
    const target = questions[current];
    if (!target || target.id !== questionId) return;

    if (instantFeedback) {
      if (feedbackTimer.current) {
        clearTimeout(feedbackTimer.current);
        feedbackTimer.current = null;
      }
      if (!isQuestionAnswered(target.type, value)) return;
      if (target.type === "single" || target.type === "judge") {
        void check(target, value);
      } else if (target.type === "multiple") {
        // 多选可能在连续勾选，停止操作后再自动判题
        feedbackTimer.current = setTimeout(() => {
          feedbackTimer.current = null;
          void check(target, value);
        }, 800);
      }
      return;
    }

    if (!autoAdvance) return;
    if (!isQuestionAnswered(target.type, value)) return;
    if (target.type === "single" || target.type === "judge") {
      advanceTimer.current = setTimeout(() => {
        advanceTimer.current = null;
        void advanceNext();
      }, 250);
    } else if (target.type === "multiple") {
      advanceTimer.current = setTimeout(() => {
        advanceTimer.current = null;
        void advanceNext();
      }, MULTIPLE_ADVANCE_DELAY);
    }
  }

  if (mode === "recite") {
    return (
      <div>
        <PageHeader
          title={`背题模式 · ${bankName}`}
          description={`共 ${totalQuestions} 道题目，答案与解析已直接展示`}
          actions={
            <Button onClick={() => void submit()} disabled={submitting}>
              {submitting ? "提交中…" : "完成背题"}
            </Button>
          }
        />
        <div className="space-y-4">
          {questions.map((question, index) => (
            <QuestionView
              key={question.id}
              question={{ ...question, favorite: favorites[question.id] }}
              index={index}
              total={totalQuestions}
              value={answers[question.id]}
              disabled
              reveal
              onToggleFavorite={() => void favorite(question.id)}
              onReport={() => setReportId(question.id)}
            />
          ))}
        </div>
        <div className="mt-6 flex justify-center">
          {questions.length < totalQuestions ? (
            <Button variant="outline" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? "加载中…" : `加载更多（已显示 ${questions.length}/${totalQuestions}）`}
            </Button>
          ) : (
            <Button size="lg" onClick={() => void submit()} disabled={submitting}>
              {submitting ? "提交中…" : "完成背题"}
            </Button>
          )}
        </div>
        <ReportDialog questionId={reportId} open={!!reportId} onOpenChange={(open) => !open && setReportId(null)} />
      </div>
    );
  }

  const question = questions[current];
  const grade = grades[question?.id];

  return (
    <div>
      <PageHeader
        title={`普通练习 · ${bankName}`}
        description={`共 ${totalQuestions} 道题，已加载 ${questions.length} 道，已作答 ${answeredCount} 道`}
        actions={
          instantFeedback ? (
            <span className="rounded-xl border px-3 py-2 text-sm text-muted-foreground">
              答完自动显示结果
            </span>
          ) : (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm">
              <Switch checked={autoAdvance} onCheckedChange={toggleAutoAdvance} />
              <span className="whitespace-nowrap">答题后自动切换</span>
            </label>
          )
        }
      />
      <div className="mb-2">
        <Progress value={((current + 1) / totalQuestions) * 100} />
      </div>
      <p className="mb-4 hidden text-xs text-muted-foreground sm:block">
        快捷键：1-4 选择选项，Enter 下一题
      </p>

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
            question={{
              ...question,
              favorite: favorites[question.id],
              analysis: aiAnalyses[question.id] ?? question.analysis,
              analysisSources: aiAnalyses[question.id] ? aiSources[question.id] : question.analysisSources,
            }}
            index={current}
            total={totalQuestions}
            value={answers[question.id]}
            onChange={(value) => updateAnswer(question.id, value)}
            reveal={!!revealed[question.id]}
            onToggleFavorite={() => void favorite(question.id)}
            onReport={() => setReportId(question.id)}
            result={
              grade
                ? { correct: grade.correct, correctAnswer: grade.correctAnswer }
                : null
            }
          />
        </div>
      )}

      {question && mode === "practice" && aiAnalysisEnabled && (
        <div className="mt-3">
          {aiAnalyses[question.id] ? (
            !revealed[question.id] && (
              <div className="rounded-xl border border-dashed bg-muted/40 p-4 text-sm">
                <p className="mb-1 flex items-center gap-1.5 font-medium">
                  <Sparkles className="h-4 w-4 text-primary" /> AI 解析
                </p>
                <p className="whitespace-pre-wrap text-muted-foreground">{aiAnalyses[question.id]}</p>
                {aiSources[question.id]?.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    依据：
                    {aiSources[question.id]
                      .map((source) => `《${source.title}》第 ${source.position} 段`)
                      .join("；")}
                  </p>
                )}
              </div>
            )
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadAnalysis(question.id)}
              disabled={aiLoadingId === question.id}
            >
              <Sparkles />
              {aiLoadingId === question.id ? "AI 解析生成中…" : "AI 解析"}
            </Button>
          )}
        </div>
      )}

      {grade && (
        <div className="mt-3 rounded-lg border border-dashed p-4 text-sm">
          <p className={grade.correct ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}>
            {grade.correct ? "回答正确" : "回答错误"}
            {grade.similarity !== undefined && ` · 相似度 ${grade.similarity}%`}
            {grade.level === "excellent" && " · 优秀"}
            {grade.level === "good" && " · 良好"}
            {grade.level === "fair" && " · 中等"}
            {grade.level === "pass" && " · 及格"}
            {grade.level === "fail" && " · 待加强"}
          </p>
          {!grade.correct && <p className="mt-1 text-muted-foreground">正确答案：{grade.correctAnswerText}</p>}
          {instantFeedback && (
            <div className="mt-3">
              {current < totalQuestions - 1 ? (
                <Button className="w-full sm:w-auto" onClick={() => void advanceNext()} disabled={loadingMore}>
                  {loadingMore ? "加载中…" : "下一题"} <ArrowRight />
                </Button>
              ) : (
                <Button className="w-full sm:w-auto" onClick={() => void submit()} disabled={submitting}>
                  {submitting ? "提交中…" : "提交练习"}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" onClick={() => goTo(current - 1)} disabled={current === 0}>
          <ArrowLeft /> 上一题
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => void favorite(question.id)} title="收藏">
            <Star className={favorites[question.id] ? "fill-current text-amber-500" : ""} />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setReportId(question.id)} title="纠错">
            <Flag />
          </Button>
          {!revealed[question.id] && (
            <Button variant="secondary" onClick={() => void check(question)}>
              <CheckCircle2 /> 检查答案
            </Button>
          )}
          {current < totalQuestions - 1 ? (
            <Button onClick={() => void advanceNext()} disabled={loadingMore}>
              {loadingMore ? "加载中…" : "下一题"} <ArrowRight />
            </Button>
          ) : (
            <Button onClick={() => void submit()} disabled={submitting}>
              {submitting ? "提交中…" : "提交练习"}
            </Button>
          )}
        </div>
      </div>

      <ReportDialog questionId={reportId} open={!!reportId} onOpenChange={(open) => !open && setReportId(null)} />
    </div>
  );
}
