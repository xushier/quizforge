"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BellRing,
  FileText,
  History,
  Megaphone,
  Pencil,
  Plus,
  Send,
  Trash2,
  Webhook,
} from "lucide-react";
import { CHANNEL_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input, Label, Select, Switch, Textarea } from "@/components/ui/form";
import { DateTimePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ChannelItem {
  id: string;
  name: string;
  type: string;
  typeLabel: string;
  config: Record<string, string>;
  enabled: boolean;
}

interface RuleItem {
  event: string;
  label: string;
  enabled: boolean;
  channelIds: string[];
}

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  level: string;
  expiresAt: string | null;
  createdAt: string;
}

interface LogItem {
  id: string;
  event: string;
  channelName: string;
  title: string;
  status: string;
  error: string | null;
  createdAt: string;
}

interface TemplateItem {
  event: string;
  label: string;
  title: string;
  content: string;
}

const TEMPLATE_HINTS: Record<string, string> = {
  exam_created: "可用变量：{examTitle} {startText} {startTime} {duration} {totalScore} {typeText}",
  exam_reminder: "可用变量：{examTitle} {startTime} {duration}",
  exam_submitted: "可用变量：{examTitle} {userName} {score} {maxScore}",
  exam_finished: "可用变量：{examTitle}",
  exam_absent: "可用变量：{examTitle} {endTime} {absentCount} {absentNames}",
};

const CHANNEL_TYPES = Object.keys(CHANNEL_LABELS);

const CONFIG_FIELDS: Record<
  string,
  Array<{ key: string; label: string; placeholder?: string; hint?: string; secret?: boolean }>
> = {
  webhook: [{ key: "url", label: "Webhook 地址", placeholder: "https://example.com/webhook" }],
  wecom: [
    {
      key: "webhook",
      label: "群机器人 Webhook",
      placeholder: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...",
    },
  ],
  dingtalk: [
    {
      key: "webhook",
      label: "机器人 Webhook",
      placeholder: "https://oapi.dingtalk.com/robot/send?access_token=...",
    },
    { key: "secret", label: "加签密钥", placeholder: "SEC...", hint: "可选，机器人启用加签时填写" },
  ],
  feishu: [
    {
      key: "webhook",
      label: "机器人 Webhook",
      placeholder: "https://open.feishu.cn/open-apis/bot/v2/hook/...",
    },
    { key: "secret", label: "签名校验密钥", hint: "可选，开启签名校验时填写" },
  ],
  telegram: [
    { key: "token", label: "Bot Token", placeholder: "123456789:AA..." },
    { key: "chatId", label: "Chat ID", placeholder: "-1001234567890" },
  ],
  ntfy: [
    { key: "url", label: "服务器地址", placeholder: "https://ntfy.sh" },
    { key: "topic", label: "主题 Topic", placeholder: "quizforge" },
    { key: "token", label: "访问 Token", hint: "可选，私有主题时填写" },
  ],
  webpush: [],
};

const LEVEL_LABELS: Record<string, string> = {
  info: "普通",
  warning: "重要",
  success: "喜报",
  urgent: "紧急",
};
const LEVEL_VARIANTS: Record<string, "secondary" | "warning" | "success" | "destructive"> = {
  info: "secondary",
  warning: "warning",
  success: "success",
  urgent: "destructive",
};

export function NotificationSettings({
  channels,
  rules,
  templates,
  notices,
  logs,
  webpushReady,
}: {
  channels: ChannelItem[];
  rules: RuleItem[];
  templates: TemplateItem[];
  notices: NoticeItem[];
  logs: LogItem[];
  webpushReady: boolean;
}) {
  const router = useRouter();

  return (
    <Tabs defaultValue="channels">
      <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
        <TabsTrigger value="channels">
          <Webhook className="mr-1.5 h-4 w-4" /> 通知渠道
        </TabsTrigger>
        <TabsTrigger value="rules">
          <BellRing className="mr-1.5 h-4 w-4" /> 自动通知
        </TabsTrigger>
        <TabsTrigger value="templates">
          <FileText className="mr-1.5 h-4 w-4" /> 通知文案
        </TabsTrigger>
        <TabsTrigger value="notices">
          <Megaphone className="mr-1.5 h-4 w-4" /> 系统公告
        </TabsTrigger>
        <TabsTrigger value="logs">
          <History className="mr-1.5 h-4 w-4" /> 发送日志
        </TabsTrigger>
      </TabsList>

      <TabsContent value="channels">
        <ChannelsPanel channels={channels} webpushReady={webpushReady} onChanged={() => router.refresh()} />
      </TabsContent>
      <TabsContent value="rules">
        <RulesPanel rules={rules} channels={channels} onChanged={() => router.refresh()} />
      </TabsContent>
      <TabsContent value="templates">
        <TemplatesPanel templates={templates} />
      </TabsContent>
      <TabsContent value="notices">
        <NoticesPanel notices={notices} channels={channels} onChanged={() => router.refresh()} />
      </TabsContent>
      <TabsContent value="logs">
        <LogsPanel logs={logs} />
      </TabsContent>
    </Tabs>
  );
}

function ChannelsPanel({
  channels,
  webpushReady,
  onChanged,
}: {
  channels: ChannelItem[];
  webpushReady: boolean;
  onChanged: () => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ChannelItem | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState("wecom");
  const [config, setConfig] = useState<Record<string, string>>({});
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChannelItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  function openCreate() {
    setEditing(null);
    setName("");
    setType("wecom");
    setConfig({});
    setEnabled(true);
    setDialogOpen(true);
  }

  function openEdit(channel: ChannelItem) {
    setEditing(channel);
    setName(channel.name);
    setType(channel.type);
    setConfig({ ...channel.config });
    setEnabled(channel.enabled);
    setDialogOpen(true);
  }

  async function save() {
    if (!name.trim()) {
      toast.error("请填写渠道名称");
      return;
    }
    setSaving(true);
    const result = editing
      ? await apiRequest(`/api/admin/channels/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name: name.trim(), config, enabled }),
        })
      : await apiRequest("/api/admin/channels", {
          method: "POST",
          body: JSON.stringify({ name: name.trim(), type, config, enabled }),
        });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(editing ? "渠道已更新" : "渠道已创建");
    setDialogOpen(false);
    onChanged();
  }

  async function toggle(channel: ChannelItem, next: boolean) {
    const result = await apiRequest(`/api/admin/channels/${channel.id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: next }),
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    onChanged();
  }

  async function test(channel: ChannelItem) {
    setTestingId(channel.id);
    const result = await apiRequest<{ ok?: boolean; message?: string }>(
      `/api/admin/channels/${channel.id}/test`,
      { method: "POST" }
    );
    setTestingId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (result.data.ok === false) {
      toast.error(result.data.message || "发送失败");
      return;
    }
    toast.success("测试消息已发送");
  }

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await apiRequest(`/api/admin/channels/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("渠道已删除");
    setDeleteTarget(null);
    onChanged();
  }

  const fields = CONFIG_FIELDS[type] || [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">通知渠道</CardTitle>
          <CardDescription>
            创建渠道后，可在「自动通知」中绑定到考试事件，或发布公告时临时选择。WebPush 渠道需在系统设置中生成
            VAPID 密钥后由用户订阅。
          </CardDescription>
        </div>
        <Button onClick={openCreate}>
          <Plus /> 新建渠道
        </Button>
      </CardHeader>
      <CardContent>
        {!webpushReady && channels.some((channel) => channel.type === "webpush") && (
          <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            尚未生成 WebPush VAPID 密钥，浏览器推送渠道将无法工作。请前往「系统设置 → WebPush」生成密钥。
          </div>
        )}

        {channels.length === 0 ? (
          <EmptyState
            icon={<Webhook />}
            title="尚未配置通知渠道"
            description="支持企业微信、钉钉、飞书、Telegram、ntfy、Webhook 与浏览器推送"
            action={
              <Button variant="outline" onClick={openCreate}>
                <Plus /> 新建渠道
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {channels.map((channel) => (
              <div
                key={channel.id}
                className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{channel.name}</span>
                    <Badge variant="outline">{channel.typeLabel}</Badge>
                    {channel.enabled ? (
                      <Badge variant="success">已启用</Badge>
                    ) : (
                      <Badge variant="secondary">已停用</Badge>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {Object.entries(channel.config)
                      .filter(([, value]) => value)
                      .map(([key, value]) => `${key}: ${key.toLowerCase().includes("key") || key === "token" ? "••••••" : value}`)
                      .join(" · ") || "暂无配置参数"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Switch
                    checked={channel.enabled}
                    onCheckedChange={(checked) => void toggle(channel, checked)}
                    aria-label="启用渠道"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={testingId === channel.id || channel.type === "webpush"}
                    onClick={() => void test(channel)}
                  >
                    {testingId === channel.id ? "发送中…" : "测试"}
                  </Button>
                  <Button variant="ghost" size="iconSm" title="编辑" onClick={() => openEdit(channel)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    title="删除"
                    onClick={() => setDeleteTarget(channel)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "编辑通知渠道" : "新建通知渠道"}</DialogTitle>
            <DialogDescription>
              配置机器人或 Webhook 地址后，可通过「测试」验证连通性。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>渠道名称</Label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：公司企业微信群"
              />
            </div>
            <div className="space-y-2">
              <Label>渠道类型</Label>
              <Select
                value={type}
                disabled={Boolean(editing)}
                onChange={(event) => {
                  setType(event.target.value);
                  setConfig({});
                }}
              >
                {CHANNEL_TYPES.map((key) => (
                  <option key={key} value={key}>
                    {CHANNEL_LABELS[key]}
                  </option>
                ))}
              </Select>
            </div>

            {fields.map((field) => (
              <div className="space-y-2" key={field.key}>
                <Label>{field.label}</Label>
                <Input
                  type={field.secret ? "password" : "text"}
                  value={config[field.key] || ""}
                  onChange={(event) =>
                    setConfig((prev) => ({ ...prev, [field.key]: event.target.value }))
                  }
                  placeholder={field.placeholder}
                />
                {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
              </div>
            ))}

            {type === "webpush" && (
              <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                WebPush 无需在此填写参数。请在「系统设置」生成 VAPID 密钥，用户将在个人设置中订阅浏览器推送。
              </p>
            )}

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">启用渠道</p>
                <p className="text-xs text-muted-foreground">停用后不会参与自动通知</p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`删除渠道「${deleteTarget?.name || ""}」？`}
        description="删除后，自动通知规则中引用该渠道的配置会一并移除。"
        destructive
        confirmText="删除"
        loading={deleting}
        onConfirm={remove}
      />
    </Card>
  );
}

function TemplatesPanel({ templates }: { templates: TemplateItem[] }) {
  const [items, setItems] = useState(templates);
  const [saving, setSaving] = useState(false);

  function update(event: string, patch: Partial<TemplateItem>) {
    setItems((prev) => prev.map((item) => (item.event === event ? { ...item, ...patch } : item)));
  }

  async function save() {
    setSaving(true);
    const values = Object.fromEntries(
      items.flatMap((item) => [
        [`notify.${item.event}.title`, item.title],
        [`notify.${item.event}.content`, item.content],
      ])
    );
    const result = await apiRequest("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ values }),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("通知文案已保存");
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="text-base">通知文案</CardTitle>
          <CardDescription>
            站内通知与外部渠道共用同一套文案，留空的标题或内容会使用内置默认文案。
          </CardDescription>
        </div>
        <Button onClick={() => void save()} disabled={saving}>
          {saving ? "保存中…" : "保存文案"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.map((item) => (
          <div key={item.event} className="space-y-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{item.label}</p>
              <span className="text-xs text-muted-foreground">{TEMPLATE_HINTS[item.event]}</span>
            </div>
            <div className="space-y-2">
              <Label>标题</Label>
              <Input
                value={item.title}
                onChange={(event) => update(item.event, { title: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>内容</Label>
              <Textarea
                rows={2}
                value={item.content}
                onChange={(event) => update(item.event, { content: event.target.value })}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function RulesPanel({
  rules,
  channels,
  onChanged,
}: {
  rules: RuleItem[];
  channels: ChannelItem[];
  onChanged: () => void;
}) {
  const [state, setState] = useState<RuleItem[]>(rules);
  const [savingEvent, setSavingEvent] = useState<string | null>(null);

  function update(event: string, patch: Partial<RuleItem>) {
    setState((prev) => prev.map((item) => (item.event === event ? { ...item, ...patch } : item)));
  }

  async function save(rule: RuleItem) {
    setSavingEvent(rule.event);
    const result = await apiRequest("/api/admin/rules", {
      method: "PUT",
      body: JSON.stringify({ event: rule.event, enabled: rule.enabled, channelIds: rule.channelIds }),
    });
    setSavingEvent(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`「${rule.label}」通知规则已保存`);
    onChanged();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">自动通知规则</CardTitle>
        <CardDescription>
          选择事件后，将通过勾选的通知渠道自动发送消息。站内通知始终会发送给相关用户。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.map((rule) => (
          <div key={rule.event} className="rounded-xl border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{rule.label}</p>
                <p className="text-xs text-muted-foreground">
                  {rule.event === "exam_created" && "创建正式考试后发送考试安排"}
                  {rule.event === "exam_reminder" && "考试开始前 30 分钟提醒考生"}
                  {rule.event === "exam_submitted" && "有考生交卷时发送提醒"}
                  {rule.event === "exam_finished" && "全部考生交卷后发送成绩统计通知"}
                  {rule.event === "exam_absent" && "考试结束后向管理员汇总缺考人员"}
                </p>
              </div>
              <Switch
                checked={rule.enabled}
                onCheckedChange={(checked) => update(rule.event, { enabled: checked })}
                aria-label={`${rule.label}开关`}
              />
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {channels.length === 0 ? (
                <p className="text-xs text-muted-foreground">请先在「通知渠道」中创建渠道</p>
              ) : (
                channels.map((channel) => {
                  const checked = rule.channelIds.includes(channel.id);
                  return (
                    <label
                      key={channel.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={!rule.enabled || !channel.enabled}
                        onCheckedChange={() =>
                          update(rule.event, {
                            channelIds: checked
                              ? rule.channelIds.filter((id) => id !== channel.id)
                              : [...rule.channelIds, channel.id],
                          })
                        }
                      />
                      <span className="flex-1 truncate">{channel.name}</span>
                      <span className="text-xs text-muted-foreground">{channel.typeLabel}</span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => void save(rule)}
                disabled={savingEvent === rule.event}
              >
                {savingEvent === rule.event ? "保存中…" : "保存规则"}
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function NoticesPanel({
  notices,
  channels,
  onChanged,
}: {
  notices: NoticeItem[];
  channels: ChannelItem[];
  onChanged: () => void;
}) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [level, setLevel] = useState("info");
  const [expiresAt, setExpiresAt] = useState("");
  const [notifyAll, setNotifyAll] = useState(true);
  const [channelIds, setChannelIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NoticeItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function publish() {
    if (!title.trim()) {
      toast.error("请填写公告标题");
      return;
    }
    setSending(true);
    const result = await apiRequest<{
      userNotified?: number;
      channelResults?: Array<{ name: string; success: boolean; message?: string }>;
    }>("/api/admin/notices", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim(),
        content,
        level,
        expiresAt: expiresAt || undefined,
        notifyAll,
        channelIds,
      }),
    });
    setSending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const failed = (result.data.channelResults || []).filter((item) => !item.success);
    const summary = [
      result.data.userNotified ? `已发送站内通知 ${result.data.userNotified} 人` : "未发送站内通知",
      result.data.channelResults?.length
        ? `渠道成功 ${result.data.channelResults.length - failed.length} / ${result.data.channelResults.length}`
        : "",
    ]
      .filter(Boolean)
      .join("，");
    if (failed.length > 0) toast.warning(`${summary}；失败：${failed.map((item) => item.name).join("、")}`);
    else toast.success(summary);
    setTitle("");
    setContent("");
    setLevel("info");
    setExpiresAt("");
    setNotifyAll(true);
    setChannelIds([]);
    onChanged();
  }

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await apiRequest(`/api/admin/notices/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("公告已删除");
    setDeleteTarget(null);
    onChanged();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">发布系统公告</CardTitle>
          <CardDescription>公告会显示在所有用户的工作台，可选择同时推送站内通知与渠道消息。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>公告标题</Label>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：12 月安全考核安排" />
          </div>
          <div className="space-y-2">
            <Label>公告内容</Label>
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={4}
              placeholder="填写公告正文，可换行"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>公告级别</Label>
              <Select value={level} onChange={(event) => setLevel(event.target.value)}>
                <option value="info">普通</option>
                <option value="warning">重要</option>
                <option value="success">喜报</option>
                <option value="urgent">紧急（强提醒）</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>失效时间（可选）</Label>
              <DateTimePicker value={expiresAt} onChange={setExpiresAt} placeholder="长期有效" />
            </div>
          </div>

          {level === "urgent" && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              紧急公告发送站内通知后，用户会在下一次打开页面时看到强提醒弹窗，倒计时 10 秒结束前无法确认或关闭。
            </p>
          )}

          <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">发送站内通知</p>
              <p className="text-xs text-muted-foreground">通知全部启用的用户</p>
            </div>
            <Switch checked={notifyAll} onCheckedChange={setNotifyAll} />
          </div>

          <div className="space-y-2">
            <Label>同时推送到渠道</Label>
            {channels.length === 0 ? (
              <p className="text-xs text-muted-foreground">暂无可用渠道</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {channels.map((channel) => {
                  const checked = channelIds.includes(channel.id);
                  return (
                    <label
                      key={channel.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={!channel.enabled}
                        onCheckedChange={() =>
                          setChannelIds((prev) =>
                            prev.includes(channel.id)
                              ? prev.filter((id) => id !== channel.id)
                              : [...prev, channel.id]
                          )
                        }
                      />
                      <span className="truncate">{channel.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <Button className="w-full" onClick={() => void publish()} disabled={sending}>
            <Send /> {sending ? "发送中…" : "发布公告"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">最近公告</CardTitle>
          <CardDescription>共 {notices.length} 条，最新在前</CardDescription>
        </CardHeader>
        <CardContent>
          {notices.length === 0 ? (
            <EmptyState icon={<Megaphone />} title="暂无公告" description="发布后将在此处展示" />
          ) : (
            <div className="space-y-3">
              {notices.map((notice) => (
                <div key={notice.id} className="rounded-xl border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{notice.title}</span>
                        <Badge variant={LEVEL_VARIANTS[notice.level] || "secondary"}>
                          {LEVEL_LABELS[notice.level] || notice.level}
                        </Badge>
                        {notice.expiresAt && (
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(notice.expiresAt).getTime() < Date.now() ? "已失效" : `至 ${formatDateTime(notice.expiresAt)}`}
                          </span>
                        )}
                      </div>
                      {notice.content && (
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">
                          {notice.content}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-muted-foreground">{formatDateTime(notice.createdAt)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      title="删除公告"
                      onClick={() => setDeleteTarget(notice)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`删除公告「${deleteTarget?.title || ""}」？`}
        description="公告将从用户工作台移除，已发送的站内通知不受影响。"
        destructive
        confirmText="删除"
        loading={deleting}
        onConfirm={remove}
      />
    </div>
  );
}

function LogsPanel({ logs }: { logs: LogItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">发送日志</CardTitle>
        <CardDescription>最近 50 条渠道发送记录</CardDescription>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <EmptyState icon={<History />} title="暂无发送记录" description="渠道消息发送后会在此记录结果" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">时间</th>
                  <th className="px-3 py-2 text-left">事件</th>
                  <th className="px-3 py-2 text-left">渠道</th>
                  <th className="px-3 py-2 text-left">标题</th>
                  <th className="px-3 py-2 text-left">结果</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-t align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-3 py-2 text-xs">{log.event}</td>
                    <td className="px-3 py-2 text-xs">{log.channelName || "-"}</td>
                    <td className="max-w-[240px] px-3 py-2">
                      <p className="truncate">{log.title}</p>
                      {log.error && <p className="mt-0.5 line-clamp-2 text-xs text-destructive">{log.error}</p>}
                    </td>
                    <td className="px-3 py-2">
                      {log.status === "success" ? (
                        <Badge variant="success">成功</Badge>
                      ) : (
                        <Badge variant="destructive">失败</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
