import { prisma } from "@/lib/db";
import { requirePageAdmin } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { safeJson } from "@/lib/utils";
import { EXAM_EVENT_LABELS, CHANNEL_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/ui/misc";
import { NotificationSettings } from "./notification-settings";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  await requirePageAdmin();

  const [channels, rules, notices, logs, webpushSetting, settings] = await Promise.all([
    prisma.notificationChannel.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.notificationRule.findMany(),
    prisma.systemNotice.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.notificationLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.systemSetting.findUnique({ where: { key: "webpush.publicKey" } }),
    getSettings(),
  ]);

  const events = Object.keys(EXAM_EVENT_LABELS);

  const ruleMap = new Map(rules.map((rule) => [rule.event, rule]));

  return (
    <div>
      <PageHeader
        title="通知配置"
        description="配置通知渠道、自动通知规则，发布系统公告并查看发送日志"
      />
      <NotificationSettings
        webpushReady={Boolean(webpushSetting?.value)}
        channels={channels.map((channel) => ({
          id: channel.id,
          name: channel.name,
          type: channel.type,
          typeLabel: CHANNEL_LABELS[channel.type] || channel.type,
          config: safeJson<Record<string, string>>(channel.config, {}),
          enabled: channel.enabled,
        }))}
        rules={events.map((event) => {
          const rule = ruleMap.get(event);
          return {
            event,
            label: EXAM_EVENT_LABELS[event] || event,
            enabled: rule?.enabled ?? false,
            channelIds: safeJson<string[]>(rule?.channelIds, []),
          };
        })}
        templates={events.map((event) => ({
          event,
          label: EXAM_EVENT_LABELS[event] || event,
          title: settings[`notify.${event}.title`] || "",
          content: settings[`notify.${event}.content`] || "",
        }))}
        notices={notices.map((notice) => ({
          id: notice.id,
          title: notice.title,
          content: notice.content,
          level: notice.level,
          expiresAt: notice.expiresAt?.toISOString() ?? null,
          createdAt: notice.createdAt.toISOString(),
        }))}
        logs={logs.map((log) => ({
          id: log.id,
          event: log.event,
          channelName: log.channelName,
          title: log.title,
          status: log.status,
          error: log.error,
          createdAt: log.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
