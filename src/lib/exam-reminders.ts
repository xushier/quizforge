import { prisma } from "./db";
import {
  createInAppNotifications,
  dispatchEvent,
  getAdminIds,
  resolveNotificationText,
} from "./notify";
import { safeJson } from "./utils";

/** 开始前提醒的时间窗口：30 分钟。 */
const REMINDER_WINDOW_MS = 30 * 60 * 1000;
/** 定时扫描间隔：1 分钟。 */
const SCAN_INTERVAL_MS = 60 * 1000;

function formatDateTime(value: Date) {
  return value.toLocaleString("zh-CN", { hour12: false });
}

function examDuration(exam: { startAt: Date; endAt: Date | null; config: string }) {
  const config = safeJson<{ duration?: number }>(exam.config, {});
  if (config.duration && config.duration > 0) return config.duration;
  if (exam.endAt) {
    return Math.max(1, Math.round((exam.endAt.getTime() - exam.startAt.getTime()) / 60000));
  }
  return 0;
}

/** 考试开始前提醒：向所有考生发送站内通知，并触发通知渠道。 */
async function sendStartReminders() {
  const now = new Date();
  const soon = new Date(now.getTime() + REMINDER_WINDOW_MS);
  const exams = await prisma.exam.findMany({
    where: {
      status: "scheduled",
      reminderSentAt: null,
      startAt: { gt: now, lte: soon },
    },
    include: { participants: { select: { userId: true } } },
  });

  for (const exam of exams) {
    const claimed = await prisma.exam.updateMany({
      where: { id: exam.id, reminderSentAt: null },
      data: { reminderSentAt: new Date() },
    });
    if (claimed.count === 0) continue;

    const userIds = exam.participants.map((participant) => participant.userId);
    if (userIds.length === 0) continue;

    const notification = await resolveNotificationText(
      "exam_reminder",
      {
        title: "考试即将开始：{examTitle}",
        content: "考试「{examTitle}」将于 {startTime} 开始，时长 {duration} 分钟，请提前做好准备。",
      },
      {
        examTitle: exam.title,
        startTime: formatDateTime(exam.startAt),
        duration: examDuration(exam),
      }
    );

    await createInAppNotifications(userIds, {
      title: notification.title,
      content: notification.content,
      type: "exam",
      link: `/exams/${exam.id}`,
    });
    void dispatchEvent("exam_reminder", notification.title, notification.content, {
      userIds,
      link: `/exams/${exam.id}`,
    });
  }
}

/** 缺考提醒：考试结束后，将未交卷名单汇总给管理员。 */
async function sendAbsentReminders() {
  const now = new Date();
  const exams = await prisma.exam.findMany({
    where: { absentNotifiedAt: null, endAt: { lt: now } },
    include: {
      participants: {
        where: { status: { not: "submitted" } },
        include: { user: { select: { displayName: true } } },
      },
    },
  });

  for (const exam of exams) {
    const claimed = await prisma.exam.updateMany({
      where: { id: exam.id, absentNotifiedAt: null },
      data: { absentNotifiedAt: new Date() },
    });
    if (claimed.count === 0) continue;

    const absent = exam.participants;
    if (absent.length === 0) continue;

    const adminIds = await getAdminIds();
    if (adminIds.length === 0) continue;

    const names = absent.map((participant) => participant.user.displayName);
    const absentNames =
      names.slice(0, 10).join("、") + (names.length > 10 ? ` 等 ${names.length} 人` : "");

    const notification = await resolveNotificationText(
      "exam_absent",
      {
        title: "缺考提醒：{examTitle}",
        content: "考试「{examTitle}」已于 {endTime} 结束，共 {absentCount} 人缺考：{absentNames}。",
      },
      {
        examTitle: exam.title,
        endTime: exam.endAt ? formatDateTime(exam.endAt) : "",
        absentCount: absent.length,
        absentNames,
      }
    );

    await createInAppNotifications(adminIds, {
      title: notification.title,
      content: notification.content,
      type: "exam",
      link: `/admin/exams/${exam.id}`,
    });
    void dispatchEvent("exam_absent", notification.title, notification.content, {
      link: `/admin/exams/${exam.id}`,
    });
  }
}

export async function runExamReminderScan() {
  await sendStartReminders();
  await sendAbsentReminders();
}

/** 启动轻量定时扫描；进程内只会启动一次。 */
export function startExamReminderScheduler() {
  const store = globalThis as unknown as {
    __qfExamReminderTimer?: ReturnType<typeof setInterval>;
  };
  if (store.__qfExamReminderTimer) return store.__qfExamReminderTimer;

  const run = () => {
    void runExamReminderScan().catch((error) => {
      console.error("[exam-reminder] 扫描失败", error);
    });
  };
  const initial = setTimeout(run, 10_000);
  (initial as { unref?: () => void }).unref?.();
  const timer = setInterval(run, SCAN_INTERVAL_MS);
  (timer as { unref?: () => void }).unref?.();
  store.__qfExamReminderTimer = timer;
  return timer;
}
