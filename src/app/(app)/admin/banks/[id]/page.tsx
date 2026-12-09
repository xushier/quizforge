import { notFound } from "next/navigation";
import { BookMarked, Download, FileText, ShieldCheck, Sparkles, Upload, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageStaff } from "@/lib/page";
import { canManageBank, getBankCoveredUserCounts } from "@/lib/access";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { safeJson } from "@/lib/utils";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { BankQuestionManager } from "./question-manager";
import { BankSettingsButton } from "./bank-settings-button";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function AdminBankDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    page?: string;
    type?: string;
    keyword?: string;
    focus?: string;
    tag?: string;
    difficulty?: string;
  }>;
}) {
  const user = await requirePageStaff();
  const { id } = await params;
  const query = await searchParams;

  const bank = await prisma.questionBank.findUnique({
    where: { id },
    include: {
      _count: { select: { documents: true, groupGrants: true } },
    },
  });
  if (!bank || !(await canManageBank(user, id))) notFound();
  const coveredUserCount = (await getBankCoveredUserCounts([id])).get(id) ?? 0;

  const page = Math.max(1, Number(query.page) || 1);
  const type = query.type || "";
  const keyword = (query.keyword || "").trim();
  const focus = (query.focus || "").trim();
  const tag = (query.tag || "").trim();
  const difficulty = ["1", "2", "3"].includes(query.difficulty || "") ? query.difficulty! : "";
  const where = {
    bankId: id,
    ...(type ? { type } : {}),
    ...(keyword ? { content: { contains: keyword } } : {}),
    ...(tag ? { tags: { contains: `"${tag}"` } } : {}),
    ...(difficulty ? { difficulty: Number(difficulty) } : {}),
  };

  const [questions, total, groups, focusedQuestion, tagRows] = await Promise.all([
    prisma.question.findMany({
      where,
      include: { _count: { select: { children: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.question.count({ where }),
    prisma.question.groupBy({
      by: ["type"],
      where: { bankId: id },
      _count: { _all: true },
    }),
    focus
      ? prisma.question.findFirst({
          where: { id: focus, bankId: id },
          include: { _count: { select: { children: true } } },
        })
      : Promise.resolve(null),
    prisma.question.findMany({
      where: { bankId: id },
      select: { tags: true },
      distinct: ["tags"],
    }),
  ]);

  const tagOptions = [...new Set(tagRows.flatMap((row) => safeJson<string[]>(row.tags, [])))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "zh-CN"));

  const displayQuestions =
    focusedQuestion && !questions.some((question) => question.id === focusedQuestion.id)
      ? [focusedQuestion, ...questions]
      : questions;

  const counts = Object.fromEntries(groups.map((item) => [item.type, item._count._all])) as Record<string, number>;
  const totalQuestions = Object.values(counts).reduce((sum, value) => sum + value, 0);

  return (
    <div>
      <PageHeader
        title={bank.name}
        description={bank.description || "题库管理"}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <a href={`/admin/banks/${bank.id}/import`}>
                <Upload /> 导入题目
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`/admin/banks/${bank.id}/quality`}>
                <ShieldCheck /> 题目质检
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`/admin/banks/${bank.id}/ai`}>
                <Sparkles /> AI 工具
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`/admin/banks/${bank.id}/documents`}>
                <FileText /> 知识库
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`/api/admin/banks/${bank.id}/export`}>
                <Download /> 导出
              </a>
            </Button>
            {user.role === "admin" && (
              <Button variant="outline" asChild>
                <a href={`/admin/banks/${bank.id}/access`}>
                  <Users /> 授权
                </a>
              </Button>
            )}
            <BankSettingsButton bankId={bank.id} name={bank.name} description={bank.description} />
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Badge variant="soft">
          <BookMarked className="mr-1 h-3 w-3" /> 共 {totalQuestions} 道题目
        </Badge>
        {Object.entries(counts).map(([questionType, count]) => (
          <Badge key={questionType} variant="outline">
            {TYPE_LABELS[questionType as QuestionType] || questionType} {count}
          </Badge>
        ))}
        <Badge variant="outline">{bank._count.documents} 个知识文档</Badge>
        <Badge variant="outline">
          授权：{bank._count.groupGrants} 个分组 / {coveredUserCount} 名用户
        </Badge>
      </div>

      <BankQuestionManager
        bankId={bank.id}
        questions={displayQuestions.map((question) => ({
          id: question.id,
          type: question.type,
          content: question.content,
          options: question.options,
          answer: question.answer,
          analysis: question.analysis,
          difficulty: question.difficulty,
          tags: question.tags,
          status: question.status,
          parentId: question.parentId,
          deriveRule: question.deriveRule,
          childCount: question._count.children,
        }))}
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        type={type}
        keyword={keyword}
        focus={focus}
        tag={tag}
        difficulty={difficulty}
        tagOptions={tagOptions}
      />
    </div>
  );
}
