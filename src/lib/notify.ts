import { createHmac } from "crypto";
import webpush from "web-push";
import type { NotificationChannel } from "@prisma/client";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { safeJson } from "./utils";

type ChannelConfig = Record<string, string>;

interface SendResult {
  success: boolean;
  message?: string;
}

function hmacBase64(secret: string, value: string) {
  return createHmac("sha256", secret).update(value).digest("base64");
}

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    return await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function responseMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  return `${response.status} ${response.statusText}${text ? `：${text.slice(0, 200)}` : ""}`;
}

export async function sendChannelMessage(
  channel: Pick<NotificationChannel, "type" | "config" | "name">,
  title: string,
  content: string
): Promise<SendResult> {
  const config = safeJson<ChannelConfig>(channel.config, {});
  const text = `${title}${content ? `\n${content}` : ""}`;

  try {
    if (channel.type === "webhook") {
      if (!config.url) return { success: false, message: "缺少 Webhook 地址" };
      const response = await postJson(config.url, { title, content, text });
      if (!response.ok) return { success: false, message: await responseMessage(response) };
      return { success: true };
    }

    if (channel.type === "wecom") {
      if (!config.webhook) return { success: false, message: "缺少企业微信机器人 Webhook" };
      const response = await postJson(config.webhook, {
        msgtype: "markdown",
        markdown: { content: `**${title}**\n${content || ""}`.slice(0, 4000) },
      });
      if (!response.ok) return { success: false, message: await responseMessage(response) };
      return { success: true };
    }

    if (channel.type === "dingtalk") {
      if (!config.webhook) return { success: false, message: "缺少钉钉机器人 Webhook" };
      let url = config.webhook;
      if (config.secret) {
        const timestamp = Date.now();
        const sign = encodeURIComponent(hmacBase64(config.secret, `${timestamp}\n${config.secret}`));
        url += `${url.includes("?") ? "&" : "?"}timestamp=${timestamp}&sign=${sign}`;
      }
      const response = await postJson(url, {
        msgtype: "markdown",
        markdown: { title, text: `### ${title}\n\n${content || ""}`.slice(0, 4000) },
      });
      if (!response.ok) return { success: false, message: await responseMessage(response) };
      return { success: true };
    }

    if (channel.type === "feishu") {
      if (!config.webhook) return { success: false, message: "缺少飞书机器人 Webhook" };
      const body: Record<string, unknown> = {
        msg_type: "text",
        content: { text: text.slice(0, 4000) },
      };
      if (config.secret) {
        const timestamp = Math.floor(Date.now() / 1000);
        body.timestamp = String(timestamp);
        body.sign = hmacBase64(config.secret, `${timestamp}\n${config.secret}`);
      }
      const response = await postJson(config.webhook, body);
      if (!response.ok) return { success: false, message: await responseMessage(response) };
      return { success: true };
    }

    if (channel.type === "telegram") {
      if (!config.token || !config.chatId) return { success: false, message: "缺少 Telegram Token 或 Chat ID" };
      const response = await postJson(
        `https://api.telegram.org/bot${config.token}/sendMessage`,
        { chat_id: config.chatId, text: text.slice(0, 4000), disable_web_page_preview: true }
      );
      if (!response.ok) return { success: false, message: await responseMessage(response) };
      return { success: true };
    }

    if (channel.type === "ntfy") {
      if (!config.topic) return { success: false, message: "缺少 ntfy 主题" };
      const base = (config.url || "https://ntfy.sh").replace(/\/+$/, "");
      const headers: Record<string, string> = {};
      if (config.token) headers.authorization = `Bearer ${config.token}`;
      const response = await postJson(
        base,
        { topic: config.topic, title, message: content || title, tags: ["memo"] },
        headers
      );
      if (!response.ok) return { success: false, message: await responseMessage(response) };
      return { success: true };
    }

    if (channel.type === "webpush") {
      return { success: false, message: "WebPush 渠道由用户订阅后自动发送" };
    }

    return { success: false, message: `未知渠道类型：${channel.type}` };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function sendWebPush(
  userIds: string[] | null,
  title: string,
  content: string,
  link = "/notifications"
): Promise<{ sent: number; failed: number; error?: string }> {
  const settings = await getSettings();
  const publicKey = settings["webpush.publicKey"];
  const privateKey = settings["webpush.privateKey"];
  if (!publicKey || !privateKey) {
    return { sent: 0, failed: 0, error: "未配置 WebPush VAPID 密钥" };
  }
  try {
    webpush.setVapidDetails(settings["webpush.subject"] || "mailto:admin@example.com", publicKey, privateKey);
  } catch (error) {
    return { sent: 0, failed: 0, error: error instanceof Error ? error.message : "VAPID 配置错误" };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: userIds && userIds.length > 0 ? { userId: { in: userIds } } : {},
  });

  let sent = 0;
  let failed = 0;
  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify({ title, body: content || title, url: link })
      );
      sent++;
    } catch (error) {
      failed++;
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.delete({ where: { id: subscription.id } }).catch(() => {});
      }
    }
  }
  return { sent, failed };
}

export interface DispatchResult {
  channel: string;
  type: string;
  success: boolean;
  message?: string;
}

/** 按通知规则发送渠道消息。 */
export async function dispatchEvent(
  event: string,
  title: string,
  content: string,
  options?: { userIds?: string[]; link?: string }
): Promise<DispatchResult[]> {
  const rule = await prisma.notificationRule.findUnique({ where: { event } });
  if (!rule || !rule.enabled) return [];
  const channelIds = safeJson<string[]>(rule.channelIds, []);
  if (channelIds.length === 0) return [];
  const channels = await prisma.notificationChannel.findMany({
    where: { id: { in: channelIds }, enabled: true },
  });

  const results: DispatchResult[] = [];
  for (const channel of channels) {
    let result: SendResult;
    if (channel.type === "webpush") {
      const push = await sendWebPush(options?.userIds ?? null, title, content, options?.link);
      result = {
        success: push.sent > 0,
        message: push.error || `成功 ${push.sent}，失败 ${push.failed}`,
      };
    } else {
      result = await sendChannelMessage(channel, title, content);
    }
    results.push({ channel: channel.name, type: channel.type, ...result });
    await prisma.notificationLog.create({
      data: {
        event,
        channelId: channel.id,
        channelName: channel.name,
        title,
        content,
        status: result.success ? "success" : "failed",
        error: result.success ? null : result.message || null,
      },
    });
  }
  return results;
}

export async function createInAppNotifications(
  userIds: string[],
  data: { title: string; content?: string; type?: string; link?: string }
) {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (unique.length === 0) return 0;
  await prisma.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      title: data.title,
      content: data.content || "",
      type: data.type || "system",
      link: data.link || null,
    })),
  });
  return unique.length;
}

/** 替换通知模板中的 {变量}，未提供的变量原样保留。 */
export function renderNotificationTemplate(
  template: string,
  vars: Record<string, string | number>
) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match
  );
}

/** 读取后台可自定义的通知文案，留空时使用内置默认文案。 */
export async function resolveNotificationText(
  event: string,
  fallback: { title: string; content: string },
  vars: Record<string, string | number>
) {
  const settings = await getSettings();
  const title = settings[`notify.${event}.title`] || fallback.title;
  const content = settings[`notify.${event}.content`] || fallback.content;
  return {
    title: renderNotificationTemplate(title, vars),
    content: renderNotificationTemplate(content, vars),
  };
}

export async function getAdminIds(): Promise<string[]> {
  const admins = await prisma.user.findMany({
    where: { role: "admin", status: "active" },
    select: { id: true },
  });
  return admins.map((item) => item.id);
}

export function generateVapidKeys() {
  return webpush.generateVAPIDKeys();
}

export async function sendTestNotification(channel: NotificationChannel): Promise<SendResult> {
  return sendChannelMessage(channel, "QuizForge 通知测试", "这是一条测试消息，收到即表示渠道配置成功。");
}
