import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Award, Clock, Target } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { safeJson, formatDuration } from "@/lib/utils";
import { gradeQuestionSet, loadQaConfig } from "@/lib/exam";
import { makeOptionOrderWithSeed, toQuestionDTO } from "@/lib/question";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ExamConfig } from "@/lib/types";
import { QuestionView } from "@/components/question-view";
import { ResultFilter } from "@/components/result-filter";
import { Button } from "@/components/ui/button";
import { Badge, PageHeader, StatCard } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

export default async function ExamResultPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) notFound();
  const participant = await prisma.examParticipant.findUnique({
    where: { examId_userId: { examId: id, userId: user.id } },
  });
  if (!participant) notFound();
  if (participant.status !== "submitted") redirect(`/exams/${id}`);

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });
  const answers = safeJson<Record<string, unknown>>(participant.answers, {});

  const [examQuestions, qaConfig, submittedParticipants] = await Promise.all([
    prisma.examQuestion.findMany({
      where: { examId: id },
      include: { question: true },
      orderBy: { order: "asc" },
    }),
    loadQaConfig(),
    prisma.examParticipant.findMany({
      where: { examId: id, status: "submitted" },
      select: { userId: true, totalScore: true },
      orderBy: { totalScore: "desc" },
    }),
  ]);

  const items = examQuestions.map((item) => ({ question: item.question, score: item.score }));
  const graded = gradeQuestionSet(items, answers, qaConfig);
  const rank = submittedParticipants.findIndex((item) => item.userId === user.id) + 1;
  const durationSeconds =
    participant.submittedAt && participant.startedAt
      ? Math.max(0, Math.round((participant.submittedAt.getTime() - participant.startedAt.getTime()) / 1000))
      : 0;

  const renderedItems = items.map((item, index) => {
    const detail = graded.details.find((entry) => entry.questionId === item.question.id);
    return {
      id: item.question.id,
      wrong: !!detail && !detail.correct,
      node: (
        <QuestionView
          question={toQuestionDTO(item.question, {
            reveal: true,
            score: item.score,
            optionOrder: makeOptionOrderWithSeed(
              item.question,
              config.shuffleOptions,
              `${participant.id}:${item.question.id}`
            ),
          })}
          index={index}
          total={items.length}
          value={answers[item.question.id]}
          reveal
          disabled
          hideActions
          result={detail ? { correct: detail.correct, correctAnswer: detail.correctAnswer } : null}
        />
      ),
    };
  });

  return (
    <div>
      <PageHeader
        title={`${exam.title} · 考试结果`}
        description={`交卷时间：${participant.submittedAt?.toLocaleString("zh-CN") ?? "-"}`}
        actions={
          <Button variant="outline" asChild>
            <Link href="/exams">
              <ArrowLeft /> 返回考试中心
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="总分"
          value={`${participant.totalScore} / ${exam.totalScore}`}
          icon={<Award />}
          hint={exam.totalScore > 0 ? `得分率 ${Math.round((participant.totalScore / exam.totalScore) * 100)}%` : ""}
        />
        <StatCard
          title="正确题数"
          value={`${graded.correctCount} / ${items.length}`}
          icon={<Target />}
          hint={`已作答 ${graded.answeredCount} 题`}
        />
        <StatCard title="用时" value={formatDuration(durationSeconds)} icon={<Clock />} />
        <StatCard title="排名" value={`${rank} / ${submittedParticipants.length}`} hint="按总分排序" />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.sections.map((section) => (
          <Badge key={section.type} variant="outline">
            {TYPE_LABELS[section.type as QuestionType]}：{safeJson<Record<string, number>>(participant.sectionScores, {})[section.type] ?? 0} 分
          </Badge>
        ))}
      </div>

      <div className="mt-6">
        <ResultFilter
          items={renderedItems}
          wrongCount={graded.details.filter((detail) => !detail.correct).length}
        />
      </div>
    </div>
  );
}
