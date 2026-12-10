import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpenCheck, RotateCcw } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { safeJson, formatDuration } from "@/lib/utils";
import { gradeQuestionSet, loadQaConfig } from "@/lib/exam";
import { toQuestionDTO } from "@/lib/question";
import { MODE_LABELS } from "@/lib/constants";
import type { PracticeConfig } from "@/lib/types";
import { QuestionView } from "@/components/question-view";
import { ResultFilter } from "@/components/result-filter";
import { Button } from "@/components/ui/button";
import { Badge, PageHeader, StatCard } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

export default async function PracticeResultPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  const attempt = await prisma.practiceAttempt.findFirst({ where: { id, userId: user.id } });
  if (!attempt) notFound();
  if (attempt.status !== "submitted") {
    return (
      <div>
        <PageHeader title="练习尚未完成" description="请先完成本次练习后再查看结果" />
        <Button asChild>
          <Link href={`/practice/session/${attempt.id}`}>继续练习</Link>
        </Button>
      </div>
    );
  }

  const config = safeJson<PracticeConfig>(attempt.config, {
    mode: attempt.mode as PracticeConfig["mode"],
    bankIds: [],
    shuffleQuestions: false,
    limit: 0,
    shuffleOptions: false,
  });
  const questionIds = safeJson<string[]>(attempt.questionIds, []);
  const answers = safeJson<Record<string, unknown>>(attempt.answers, {});
  const [questions, qaConfig] = await Promise.all([
    prisma.question.findMany({ where: { id: { in: questionIds } } }),
    loadQaConfig(),
  ]);
  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const scoreByType = new Map<string, number>(
    (config.sections || []).map((section) => [section.type as string, section.score])
  );

  const items = questionIds
    .map((questionId) => questionMap.get(questionId))
    .filter((question): question is NonNullable<typeof question> => !!question)
    .map((question) => ({
      question,
      score: attempt.mode === "mock" ? scoreByType.get(question.type) || 1 : 1,
    }));

  const graded = gradeQuestionSet(items, answers, qaConfig);
  const details = new Map(graded.details.map((detail) => [detail.questionId, detail]));
  const isRecite = attempt.mode === "recite";
  const durationSeconds = attempt.finishedAt
    ? Math.max(0, Math.round((attempt.finishedAt.getTime() - attempt.startedAt.getTime()) / 1000))
    : 0;

  const renderedItems = items.map((item, index) => {
    const detail = details.get(item.question.id);
    return {
      id: item.question.id,
      wrong: !isRecite && !!detail && !detail.correct,
      node: (
        <div>
          <QuestionView
            question={toQuestionDTO(item.question, {
              reveal: true,
              favorite: false,
              optionOrder: config.optionOrders?.[item.question.id],
              score: item.score,
            })}
            index={index}
            total={items.length}
            value={answers[item.question.id]}
            reveal
            disabled
            hideActions={isRecite}
            result={
              isRecite
                ? null
                : detail
                  ? { correct: detail.correct, correctAnswer: detail.correctAnswer }
                  : null
            }
          />
          {!isRecite && detail && !detail.correct && !detail.userAnswer && (
            <div className="mt-1 px-1">
              <Badge variant="outline">本题未作答</Badge>
            </div>
          )}
        </div>
      ),
    };
  });

  return (
    <div>
      <PageHeader
        title={`${MODE_LABELS[attempt.mode] || attempt.mode}结果`}
        description={`完成时间：${attempt.finishedAt?.toLocaleString("zh-CN") ?? "-"}`}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/banks">
                <ArrowLeft /> 返回题库
              </Link>
            </Button>
            {attempt.bankId && (
              <Button asChild>
                <Link href={`/banks/${attempt.bankId}`}>
                  <RotateCcw /> 再练一次
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {isRecite ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="背题完成" value={`${questionIds.length} 题`} icon={<BookOpenCheck />} />
          <StatCard title="已查看" value={`${graded.answeredCount} 题`} />
          <StatCard title="用时" value={formatDuration(durationSeconds)} />
          <StatCard title="模式" value="背题模式" hint="答案与解析已展示" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="得分"
            value={`${graded.totalScore} / ${graded.maxScore}`}
            hint={graded.maxScore > 0 ? `得分率 ${Math.round((graded.totalScore / graded.maxScore) * 100)}%` : ""}
          />
          <StatCard title="正确题数" value={`${graded.correctCount} / ${items.length}`} />
          <StatCard title="已作答" value={`${graded.answeredCount} / ${items.length}`} />
          <StatCard title="用时" value={formatDuration(durationSeconds)} />
        </div>
      )}

      <div className="mt-6">
        {isRecite ? (
          <div className="space-y-4">
            {renderedItems.map((item) => (
              <div key={item.id}>{item.node}</div>
            ))}
          </div>
        ) : (
          <ResultFilter
            items={renderedItems}
            wrongCount={graded.details.filter((detail) => !detail.correct).length}
          />
        )}
      </div>
    </div>
  );
}
