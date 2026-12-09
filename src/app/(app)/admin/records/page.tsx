import { Activity } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { MODE_LABELS, TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { formatDateTime, safeJson } from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PracticeConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

const RECORD_LIMIT = 50;

function typeSummary(counts: Map<string, number>): string {
  if (counts.size === 0) return "-";
  return [...counts.entries()]
    .map(([type, count]) => `${TYPE_LABELS[type as QuestionType] || type} ${count}`)
    .join(" · ");
}

function totalCount(counts: Map<string, number>): number {
  return [...counts.values()].reduce((sum, count) => sum + count, 0);
}

function durationText(start: Date | null, end: Date | null): string {
  if (!start || !end) return "—";
  const minutes = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000));
  return `${minutes} 分钟`;
}

export default async function AdminRecordsPage() {
  await requirePageAdmin();

  const [practiceInProgress, practiceSubmitted, examInProgress, examSubmitted] = await Promise.all([
    prisma.practiceAttempt.findMany({
      where: { status: "in_progress" },
      orderBy: { startedAt: "desc" },
      include: {
        user: { select: { username: true, displayName: true } },
        bank: { select: { name: true } },
      },
    }),
    prisma.practiceAttempt.findMany({
      where: { status: "submitted" },
      orderBy: { finishedAt: "desc" },
      take: RECORD_LIMIT,
      include: {
        user: { select: { username: true, displayName: true } },
        bank: { select: { name: true } },
      },
    }),
    prisma.examParticipant.findMany({
      where: { status: "in_progress" },
      orderBy: { startedAt: "desc" },
      include: {
        user: { select: { username: true, displayName: true } },
        exam: { select: { title: true, totalScore: true } },
      },
    }),
    prisma.examParticipant.findMany({
      where: { status: "submitted" },
      orderBy: { submittedAt: "desc" },
      take: RECORD_LIMIT,
      include: {
        user: { select: { username: true, displayName: true } },
        exam: { select: { title: true, totalScore: true } },
      },
    }),
  ]);

  const practiceAttempts = [...practiceInProgress, ...practiceSubmitted];
  const examParticipants = [...examInProgress, ...examSubmitted];

  const practiceConfigs = new Map(
    practiceAttempts.map((attempt) => [
      attempt.id,
      safeJson<PracticeConfig>(attempt.config, {
        mode: attempt.mode as PracticeConfig["mode"],
        bankIds: [],
        shuffleQuestions: false,
        limit: 0,
        shuffleOptions: false,
      }),
    ])
  );

  const bankIds = new Set<string>();
  for (const attempt of practiceAttempts) {
    if (attempt.bankId) bankIds.add(attempt.bankId);
    for (const id of practiceConfigs.get(attempt.id)?.bankIds || []) bankIds.add(id);
  }

  const questionIds = new Set<string>();
  for (const attempt of practiceAttempts) {
    for (const id of safeJson<string[]>(attempt.questionIds, [])) questionIds.add(id);
  }

  const [banks, questions, examTypeRows] = await Promise.all([
    prisma.questionBank.findMany({ where: { id: { in: [...bankIds] } }, select: { id: true, name: true } }),
    prisma.question.findMany({ where: { id: { in: [...questionIds] } }, select: { id: true, type: true } }),
    prisma.examQuestion.groupBy({
      by: ["examId", "type"],
      where: { examId: { in: [...new Set(examParticipants.map((item) => item.examId))] } },
      _count: { _all: true },
    }),
  ]);

  const bankNameMap = new Map(banks.map((bank) => [bank.id, bank.name]));
  const questionTypeMap = new Map(questions.map((question) => [question.id, question.type]));
  const examTypeMap = new Map<string, Map<string, number>>();
  for (const row of examTypeRows) {
    const map = examTypeMap.get(row.examId) || new Map<string, number>();
    map.set(row.type, row._count._all);
    examTypeMap.set(row.examId, map);
  }

  function practiceTypes(rawQuestionIds: string): Map<string, number> {
    const counts = new Map<string, number>();
    for (const id of safeJson<string[]>(rawQuestionIds, [])) {
      const type = questionTypeMap.get(id);
      if (!type) continue;
      counts.set(type, (counts.get(type) || 0) + 1);
    }
    return counts;
  }

  function practiceBanks(attemptId: string, bankId: string | null): string {
    const names = new Set<string>();
    if (bankId && bankNameMap.has(bankId)) names.add(bankNameMap.get(bankId)!);
    for (const id of practiceConfigs.get(attemptId)?.bankIds || []) {
      const name = bankNameMap.get(id);
      if (name) names.add(name);
    }
    return names.size > 0 ? [...names].join("、") : "-";
  }

  return (
    <div>
      <PageHeader
        title="练习与考试记录"
        description={`查看全部用户的练习与考试整体情况；进行中的记录标记为「练习中 / 考试中」，已结束的记录每类最多显示最近 ${RECORD_LIMIT} 条`}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            练习记录
            <Badge variant="outline">{practiceAttempts.length} 条</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {practiceAttempts.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Activity />} title="暂无练习记录" description="用户开始练习后，记录会显示在这里" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">用户</th>
                    <th className="px-4 py-3 text-left">模式</th>
                    <th className="px-4 py-3 text-left">题库</th>
                    <th className="px-4 py-3 text-left">题型数量</th>
                    <th className="px-4 py-3 text-left">成绩</th>
                    <th className="px-4 py-3 text-left">开始时间</th>
                    <th className="px-4 py-3 text-left">结束时间</th>
                    <th className="px-4 py-3 text-left">用时</th>
                    <th className="px-4 py-3 text-left">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {practiceAttempts.map((attempt) => {
                    const counts = practiceTypes(attempt.questionIds);
                    const inProgress = attempt.status === "in_progress";
                    return (
                      <tr key={attempt.id} className="border-t align-top">
                        <td className="px-4 py-3">
                          <div className="font-medium">{attempt.user.displayName || attempt.user.username}</div>
                          <div className="text-xs text-muted-foreground">{attempt.user.username}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline">{MODE_LABELS[attempt.mode] || attempt.mode}</Badge>
                        </td>
                        <td className="max-w-[220px] px-4 py-3 text-xs text-muted-foreground">
                          {practiceBanks(attempt.id, attempt.bankId)}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {typeSummary(counts)}
                          <span className="ml-1">（共 {totalCount(counts)} 题）</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                          {attempt.score} / {attempt.totalScore}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {formatDateTime(attempt.startedAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {attempt.finishedAt ? formatDateTime(attempt.finishedAt) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {durationText(attempt.startedAt, attempt.finishedAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={inProgress ? "warning" : "success"}>{inProgress ? "练习中" : "已完成"}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            考试记录
            <Badge variant="outline">{examParticipants.length} 条</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {examParticipants.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Activity />} title="暂无考试记录" description="考生进入考试后，记录会显示在这里" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">考生</th>
                    <th className="px-4 py-3 text-left">考试</th>
                    <th className="px-4 py-3 text-left">题型数量</th>
                    <th className="px-4 py-3 text-left">成绩</th>
                    <th className="px-4 py-3 text-left">开始时间</th>
                    <th className="px-4 py-3 text-left">交卷时间</th>
                    <th className="px-4 py-3 text-left">用时</th>
                    <th className="px-4 py-3 text-left">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {examParticipants.map((participant) => {
                    const counts = examTypeMap.get(participant.examId) || new Map<string, number>();
                    const inProgress = participant.status === "in_progress";
                    return (
                      <tr key={participant.id} className="border-t align-top">
                        <td className="px-4 py-3">
                          <div className="font-medium">
                            {participant.user.displayName || participant.user.username}
                          </div>
                          <div className="text-xs text-muted-foreground">{participant.user.username}</div>
                        </td>
                        <td className="max-w-[240px] px-4 py-3">{participant.exam.title}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {typeSummary(counts)}
                          <span className="ml-1">（共 {totalCount(counts)} 题）</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                          {participant.totalScore} / {participant.exam.totalScore}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {participant.startedAt ? formatDateTime(participant.startedAt) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {participant.submittedAt ? formatDateTime(participant.submittedAt) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {durationText(participant.startedAt, participant.submittedAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={inProgress ? "warning" : "success"}>
                            {inProgress ? "考试中" : "已交卷"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
