"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { TYPE_ORDER, TYPE_SHORT_LABELS, type QuestionType } from "@/lib/constants";
import type { QuestionDTO } from "@/lib/types";
import { isQuestionAnswered } from "@/lib/question";

export function AnswerCard({
  questions,
  answers,
  marked,
  current,
  onJump,
}: {
  questions: QuestionDTO[];
  answers: Record<string, unknown>;
  marked?: Record<string, boolean>;
  current: number;
  onJump: (index: number) => void;
}) {
  const groups = useMemo(() => {
    const map = new Map<QuestionType, Array<{ question: QuestionDTO; index: number }>>();
    questions.forEach((question, index) => {
      const type = question.type as QuestionType;
      if (!map.has(type)) map.set(type, []);
      map.get(type)!.push({ question, index });
    });
    return [...map.entries()].sort((a, b) => (TYPE_ORDER[a[0]] ?? 9) - (TYPE_ORDER[b[0]] ?? 9));
  }, [questions]);

  return (
    <div className="space-y-4">
      {groups.map(([type, items]) => (
        <div key={type}>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {TYPE_SHORT_LABELS[type]}题（{items.length}）
          </p>
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-8 lg:grid-cols-6">
            {items.map(({ question, index }) => {
              const answered = isQuestionAnswered(question.type, answers[question.id]);
              const isMarked = marked?.[question.id];
              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => onJump(index)}
                  className={cn(
                    "relative flex h-8 items-center justify-center rounded-md border text-xs font-medium transition-colors duration-fast ease-standard motion-reduce:transition-none",
                    answered
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-accent",
                    index === current && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                    isMarked && "border-amber-500"
                  )}
                  title={`第 ${index + 1} 题${isMarked ? "（已标记）" : ""}`}
                >
                  {index + 1}
                  {isMarked && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-3 border-t pt-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded border border-primary bg-primary" /> 已答
        </span>
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded border" /> 未答
        </span>
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded border-2 border-amber-500" /> 标记
        </span>
      </div>
    </div>
  );
}
