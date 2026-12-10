"use client";

import { useMemo } from "react";
import { Bookmark, Check, Flag, Star, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { remapAnalysisLetters } from "@/lib/analysis-text";
import { TYPE_COLORS, TYPE_LABELS, DIFFICULTY_LABELS, type QuestionType } from "@/lib/constants";
import type { Option, QuestionDTO } from "@/lib/types";
import { Badge } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";

export function formatAnswerValue(type: string, answer: unknown, options: Option[]): string {
  const keyText = (key: string) => {
    const option = options.find((item) => item.key.toUpperCase() === key.toUpperCase());
    return option ? `${key}. ${option.text}` : key;
  };
  if (type === "single") return keyText(String(answer ?? ""));
  if (type === "multiple") return (Array.isArray(answer) ? answer : []).map((key) => keyText(String(key))).join("；");
  if (type === "judge") return String(answer) === "true" ? "正确" : "错误";
  if (type === "fill") {
    const blanks = Array.isArray(answer) ? answer : [answer];
    return blanks.map((item, index) => `第 ${index + 1} 空：${item}`).join("；");
  }
  return String(answer ?? "");
}

/** 按选项乱序规则得到展示顺序，并按位置重新编号 A、B、C… */
export function displayOptionsOf(
  question: Pick<QuestionDTO, "options" | "optionOrder">
): Array<Option & { displayKey: string }> {
  const map = new Map(question.options.map((option) => [option.key, option]));
  const ordered =
    question.optionOrder && question.optionOrder.length > 0
      ? question.optionOrder.map((key) => map.get(key)).filter((item): item is Option => !!item)
      : question.options;
  return ordered.map((option, index) => ({
    ...option,
    displayKey: "ABCDEFGH"[index] || option.key,
  }));
}

function blankCount(content: string) {
  const matches = content.match(/_{2,}|＿{2,}/g);
  return Math.max(1, Math.min(8, matches?.length || 1));
}

interface QuestionViewProps {
  question: QuestionDTO;
  index: number;
  total?: number;
  value?: unknown;
  onChange?: (value: unknown) => void;
  reveal?: boolean;
  disabled?: boolean;
  marked?: boolean;
  onToggleMark?: () => void;
  onToggleFavorite?: () => void;
  onReport?: () => void;
  hideActions?: boolean;
  /** 是否展示「答错 N 次」标签，正式考试应关闭 */
  showWrongCount?: boolean;
  result?: { correct: boolean; correctAnswer?: unknown; similarity?: number; level?: string } | null;
}

const LEVEL_LABELS: Record<string, string> = {
  excellent: "优秀",
  good: "良好",
  fair: "中等",
  pass: "及格",
  fail: "待加强",
};

export function QuestionView({
  question,
  index,
  total,
  value,
  onChange,
  reveal,
  disabled,
  marked,
  onToggleMark,
  onToggleFavorite,
  onReport,
  hideActions,
  showWrongCount = true,
  result,
}: QuestionViewProps) {
  // 选项内容按乱序排列后，重新按位置标记 A、B、C…，实现真正的选项乱序
  const displayOptions = useMemo(
    () => displayOptionsOf(question),
    [question.options, question.optionOrder]
  );

  const displayKeyMap = useMemo(
    () => new Map(displayOptions.map((option) => [option.key.toUpperCase(), option.displayKey])),
    [displayOptions]
  );

  const displayAnalysis = useMemo(
    () =>
      question.analysis
        ? remapAnalysisLetters(question.analysis, question.options, question.optionOrder)
        : question.analysis,
    [question.analysis, question.options, question.optionOrder]
  );

  const answerOptions = useMemo(
    () => displayOptions.map((option) => ({ key: option.displayKey, text: option.text })),
    [displayOptions]
  );

  const blanks = useMemo(() => {
    const expected = Array.isArray(question.answer) ? question.answer.length : 0;
    return Math.max(blankCount(question.content), expected);
  }, [question.content, question.answer]);

  const fillValue = Array.isArray(value) ? (value as string[]) : [];

  function setBlank(index0: number, text: string) {
    const next = Array.from({ length: blanks }, (_, i) => fillValue[i] || "");
    next[index0] = text;
    onChange?.(next);
  }

  const type = question.type as QuestionType;
  const correctAnswer = result?.correctAnswer ?? question.answer;

  // 展示层把规范答案字母映射为重新编号后的字母
  const displayCorrectAnswer = useMemo(() => {
    if (!question.optionOrder || question.optionOrder.length === 0) return correctAnswer;
    if (Array.isArray(correctAnswer)) {
      return correctAnswer.map((key) => displayKeyMap.get(String(key).toUpperCase()) ?? key);
    }
    const key = String(correctAnswer ?? "");
    return displayKeyMap.get(key.toUpperCase()) ?? key;
  }, [correctAnswer, displayKeyMap, question.optionOrder]);

  return (
    <div className="rounded-xl border bg-card p-5 shadow-1">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-muted-foreground">
          第 {index + 1} 题{total ? ` / ${total}` : ""}
        </span>
        <Badge className={cn("border-transparent", TYPE_COLORS[type])}>{TYPE_LABELS[type]}</Badge>
        {question.score !== undefined && <Badge variant="outline">{question.score} 分</Badge>}
        {question.bankName && <Badge variant="secondary">{question.bankName}</Badge>}
        {question.difficulty > 1 && <Badge variant="outline">{DIFFICULTY_LABELS[question.difficulty]}</Badge>}
        {showWrongCount && question.wrongCount !== undefined && question.wrongCount > 0 && (
          <Badge variant="destructive">答错 {question.wrongCount} 次</Badge>
        )}
        {result && (
          <Badge variant={result.correct ? "success" : "destructive"}>
            {result.correct ? "回答正确" : "回答错误"}
          </Badge>
        )}
        {result?.similarity !== undefined && (
          <span className="text-xs text-muted-foreground">
            相似度 {result.similarity}%{result.level ? ` · ${LEVEL_LABELS[result.level] ?? ""}` : ""}
          </span>
        )}
        {!hideActions && (
          <div className="ml-auto flex items-center gap-1">
            {onToggleMark && (
              <Button
                type="button"
                variant={marked ? "default" : "ghost"}
                size="iconSm"
                onClick={onToggleMark}
                title="标记本题"
              >
                <Bookmark className="h-4 w-4" />
              </Button>
            )}
            {onToggleFavorite && (
              <Button
                type="button"
                variant="ghost"
                size="iconSm"
                onClick={onToggleFavorite}
                title={question.favorite ? "取消收藏" : "收藏本题"}
                className={question.favorite ? "text-amber-500" : ""}
              >
                <Star className={cn("h-4 w-4", question.favorite && "fill-current")} />
              </Button>
            )}
            {onReport && (
              <Button type="button" variant="ghost" size="iconSm" onClick={onReport} title="反馈题目错误">
                <Flag className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="whitespace-pre-wrap text-[15px] font-medium leading-7">{question.content}</div>

      <div className="mt-4 space-y-2">
        {type === "single" &&
          displayOptions.map((option) => {
            const selected = String(value ?? "").toUpperCase() === option.key.toUpperCase();
            const isAnswer = reveal && String(correctAnswer ?? "").toUpperCase() === option.key.toUpperCase();
            return (
              <button
                key={option.key}
                type="button"
                disabled={disabled}
                onClick={() => onChange?.(option.key)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-fast ease-standard motion-reduce:transition-none",
                  selected ? "border-primary bg-primary/5" : "hover:bg-accent/60",
                  isAnswer && "border-emerald-500 bg-emerald-500/10",
                  disabled && "cursor-default"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                    selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
                  )}
                >
                  {option.displayKey}
                </span>
                <span className="flex-1 whitespace-pre-wrap leading-6">{option.text}</span>
                {selected && <Check className="mt-1 h-4 w-4 text-primary" />}
              </button>
            );
          })}

        {type === "multiple" &&
          displayOptions.map((option) => {
            const selected = Array.isArray(value) && (value as string[]).includes(option.key);
            const isAnswer =
              reveal &&
              Array.isArray(correctAnswer) &&
              (correctAnswer as string[]).map((item) => item.toUpperCase()).includes(option.key.toUpperCase());
            return (
              <button
                key={option.key}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const current = Array.isArray(value) ? (value as string[]) : [];
                  onChange?.(
                    current.includes(option.key)
                      ? current.filter((item) => item !== option.key)
                      : [...current, option.key]
                  );
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-fast ease-standard motion-reduce:transition-none",
                  selected ? "border-primary bg-primary/5" : "hover:bg-accent/60",
                  isAnswer && "border-emerald-500 bg-emerald-500/10",
                  disabled && "cursor-default"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[11px] font-semibold",
                    selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
                  )}
                >
                  {selected ? <Check className="h-3 w-3" /> : option.displayKey}
                </span>
                <span className="flex-1 whitespace-pre-wrap leading-6">{option.text}</span>
              </button>
            );
          })}

        {type === "judge" && (
          <div className="flex gap-3">
            {[
              { value: "true", label: "正确", icon: Check },
              { value: "false", label: "错误", icon: X },
            ].map((item) => {
              const selected = String(value ?? "") === item.value;
              const isAnswer = reveal && String(correctAnswer ?? "") === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange?.(item.value)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-colors duration-fast ease-standard motion-reduce:transition-none",
                    selected ? "border-primary bg-primary/5 text-primary" : "hover:bg-accent/60",
                    isAnswer && "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                    disabled && "cursor-default"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {type === "fill" && (
          <div className="space-y-2">
            {Array.from({ length: blanks }).map((_, blankIndex) => (
              <div key={blankIndex} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-xs text-muted-foreground">第 {blankIndex + 1} 空</span>
                <Input
                  value={fillValue[blankIndex] || ""}
                  disabled={disabled}
                  onChange={(event) => setBlank(blankIndex, event.target.value)}
                  placeholder="请输入答案"
                />
              </div>
            ))}
          </div>
        )}

        {type === "qa" && (
          <Textarea
            value={String(value ?? "")}
            disabled={disabled}
            onChange={(event) => onChange?.(event.target.value)}
            placeholder="请输入你的回答"
            rows={5}
          />
        )}
      </div>

      {reveal && (
        <div className="mt-4 space-y-2 rounded-lg bg-muted/60 p-4 text-sm">
          <p>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">正确答案：</span>
            <span className="whitespace-pre-wrap">{formatAnswerValue(type, displayCorrectAnswer, answerOptions)}</span>
          </p>
          {question.analysis ? (
            <div className="space-y-1">
              <p className="whitespace-pre-wrap text-muted-foreground">
                <span className="font-medium text-foreground">解析：</span>
                {displayAnalysis}
              </p>
              {question.analysisSources && question.analysisSources.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  依据：
                  {question.analysisSources
                    .map((source) => `《${source.title}》第 ${source.position} 段`)
                    .join("；")}
                </p>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">暂无解析</p>
          )}
        </div>
      )}
    </div>
  );
}
