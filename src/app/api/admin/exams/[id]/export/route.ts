import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { fail, requireApiAdmin } from "@/lib/api";
import { safeJson } from "@/lib/utils";
import { TYPE_LABELS, type QuestionType } from "@/lib/constants";
import type { ExamConfig } from "@/lib/types";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      participants: {
        include: { user: { include: { group: true } } },
        orderBy: { user: { displayName: "asc" } },
      },
    },
  });
  if (!exam) return fail("考试不存在", 404);

  const config = safeJson<ExamConfig>(exam.config, {
    sections: [],
    duration: 60,
    allowEarlySubmit: true,
    shuffleOptions: false,
  });
  const sectionTypes = config.sections.map((section) => section.type);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("成绩单");
  sheet.columns = [
    { header: "用户名", key: "username", width: 18 },
    { header: "姓名", key: "displayName", width: 16 },
    { header: "分组", key: "group", width: 16 },
    { header: "状态", key: "status", width: 12 },
    { header: "总分", key: "totalScore", width: 10 },
    ...sectionTypes.map((type) => ({
      header: `${TYPE_LABELS[type as QuestionType] || type}得分`,
      key: `section_${type}`,
      width: 14,
    })),
    { header: "开始时间", key: "startedAt", width: 22 },
    { header: "交卷时间", key: "submittedAt", width: 22 },
  ];
  sheet.getRow(1).font = { bold: true };

  const statusLabels: Record<string, string> = {
    pending: "未开始",
    in_progress: "答题中",
    submitted: "已交卷",
  };

  for (const participant of exam.participants) {
    const sectionScores = safeJson<Record<string, number>>(participant.sectionScores, {});
    const row: Record<string, unknown> = {
      username: participant.user.username,
      displayName: participant.user.displayName,
      group: participant.user.group?.name || "",
      status: statusLabels[participant.status] || participant.status,
      totalScore: participant.status === "submitted" ? participant.totalScore : "",
      startedAt: participant.startedAt ? participant.startedAt.toLocaleString("zh-CN") : "",
      submittedAt: participant.submittedAt ? participant.submittedAt.toLocaleString("zh-CN") : "",
    };
    for (const type of sectionTypes) {
      row[`section_${type}`] = participant.status === "submitted" ? sectionScores[type] ?? 0 : "";
    }
    sheet.addRow(row);
  }

  sheet.addRow({});
  const infoRow = sheet.addRow({ username: `考试：${exam.title}`, displayName: `总分：${exam.totalScore}` });
  infoRow.font = { italic: true };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${exam.title}-成绩单.xlsx`)}`,
    },
  });
}
