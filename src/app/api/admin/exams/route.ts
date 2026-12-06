import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { pickQuestionsForSections } from "@/lib/exam";
import { createInAppNotifications, dispatchEvent, resolveNotificationText } from "@/lib/notify";
import { safeJson } from "@/lib/utils";
import { writeAudit } from "@/lib/audit";
import { QUESTION_TYPES, TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ExamSection } from "@/lib/types";

interface CreateBody {
  title?: string;
  description?: string;
  bankIds?: string[];
  sections?: ExamSection[];
  duration?: number;
  allowEarlySubmit?: boolean;
  shuffleOptions?: boolean;
  antiCheat?: boolean;
  startAt?: string;
  endAt?: string;
  groupIds?: string[];
  userIds?: string[];
}

function normalizeSections(input: ExamSection[] | undefined) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((section) => QUESTION_TYPES.includes(section.type as QuestionType))
    .map((section) => ({
      type: section.type as QuestionType,
      count: Math.max(0, Math.trunc(Number(section.count) || 0)),
      score: Math.max(0, Number(section.score) || 0),
    }))
    .filter((section) => section.count > 0);
}

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const exams = await prisma.exam.findMany({
    include: {
      _count: { select: { participants: true, questions: true } },
      banks: { include: { bank: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return ok({
    items: exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      status: exam.status,
      totalScore: exam.totalScore,
      startAt: exam.startAt,
      endAt: exam.endAt,
      participantCount: exam._count.participants,
      questionCount: exam._count.questions,
      bankNames: exam.banks.map((item) => item.bank.name),
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<CreateBody>(request);
  const title = (body.title || "").trim();
  if (!title) return fail("考试名称不能为空");

  const bankIds = [...new Set((body.bankIds || []).filter((id) => typeof id === "string"))];
  if (bankIds.length === 0) return fail("请至少选择一个题库");

  const sections = normalizeSections(body.sections);
  if (sections.length === 0) return fail("请至少配置一个题型");

  const duration = Math.max(1, Math.trunc(Number(body.duration) || 60));
  const allowEarlySubmit = body.allowEarlySubmit !== false;
  const shuffleOptions = body.shuffleOptions !== false;
  const antiCheat = body.antiCheat !== false;

  const startAt = body.startAt ? new Date(body.startAt) : new Date();
  if (Number.isNaN(startAt.getTime())) return fail("开始时间格式不正确");
  const endAt = body.endAt ? new Date(body.endAt) : null;
  if (endAt && Number.isNaN(endAt.getTime())) return fail("截止时间格式不正确");
  if (endAt && endAt.getTime() <= startAt.getTime()) return fail("截止时间必须晚于开始时间");

  const banks = await prisma.questionBank.findMany({ where: { id: { in: bankIds } } });
  if (banks.length !== bankIds.length) return fail("部分题库不存在");

  const { items, missing } = await pickQuestionsForSections(bankIds, sections);
  if (missing.length > 0) {
    return fail(
      `题库题目数量不足：${missing
        .map((item) => `${item.label}需要 ${item.required} 道，仅 ${item.available} 道`)
        .join("；")}`
    );
  }

  const groupIds = [...new Set((body.groupIds || []).filter((id) => typeof id === "string"))];
  const directUserIds = [...new Set((body.userIds || []).filter((id) => typeof id === "string"))];
  const groupUsers = groupIds.length
    ? await prisma.user.findMany({
        where: { groupId: { in: groupIds }, status: "active" },
        select: { id: true },
      })
    : [];
  const participantIds = [...new Set([...directUserIds, ...groupUsers.map((item) => item.id)])];
  if (participantIds.length === 0) return fail("请至少指定一名参与用户或一个分组");

  const totalScore = sections.reduce((sum, section) => sum + section.count * section.score, 0);
  const config = { sections, duration, allowEarlySubmit, shuffleOptions, antiCheat };

  const exam = await prisma.exam.create({
    data: {
      title,
      description: (body.description || "").trim(),
      createdById: auth.user.id,
      config: JSON.stringify(config),
      totalScore,
      startAt,
      endAt,
      status: "scheduled",
      banks: { create: bankIds.map((bankId) => ({ bankId })) },
      groupGrants: { create: groupIds.map((groupId) => ({ groupId })) },
      participants: { create: participantIds.map((userId) => ({ userId })) },
      questions: {
        create: items.map((item, index) => ({
          questionId: item.question.id,
          type: item.question.type,
          score: item.score,
          order: index,
        })),
      },
    },
  });

  const typeText = sections
    .map((section) => `${TYPE_LABELS[section.type]} ${section.count} 道 × ${section.score} 分`)
    .join("，");
  const when = startAt.getTime() > Date.now() ? `定于 ${startAt.toLocaleString("zh-CN")} 开始` : "现在即可参加";
  const notification = await resolveNotificationText(
    "exam_created",
    {
      title: "新的考试通知",
      content:
        "考试「{examTitle}」已发布，{startText}，时长 {duration} 分钟，总分 {totalScore} 分。题型：{typeText}。",
    },
    {
      examTitle: title,
      startText: when,
      startTime: startAt.toLocaleString("zh-CN"),
      duration,
      totalScore,
      typeText,
    }
  );

  await createInAppNotifications(participantIds, {
    title: notification.title,
    content: notification.content,
    type: "exam",
    link: `/exams/${exam.id}`,
  });
  void dispatchEvent("exam_created", notification.title, notification.content, {
    userIds: participantIds,
    link: `/exams/${exam.id}`,
  });
  await writeAudit({
    user: auth.user,
    action: "exam.create",
    targetType: "exam",
    targetId: exam.id,
    detail: `创建考试 ${title}，${items.length} 道题，${participantIds.length} 名考生`,
    request,
  });

  return ok({
    id: exam.id,
    totalScore,
    questionCount: items.length,
    participantCount: participantIds.length,
    sectionSummary: sections,
  });
}
