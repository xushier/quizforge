"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BellRing,
  Bot,
  DatabaseBackup,
  ImageUp,
  Loader2,
  Palette,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Switch, Textarea } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogoMark } from "@/components/logo";
import { BackupPanel } from "@/components/backup-panel";

type SettingsMap = Record<string, string>;

const AI_PRESETS: Record<string, Array<{ label: string; model: string; baseUrl: string }>> = {
  openai: [
    { label: "DeepSeek Chat", model: "deepseek-chat", baseUrl: "https://api.deepseek.com" },
    { label: "DeepSeek Reasoner", model: "deepseek-reasoner", baseUrl: "https://api.deepseek.com" },
    { label: "OpenAI GPT-4o mini", model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1" },
    { label: "OpenAI GPT-4o", model: "gpt-4o", baseUrl: "https://api.openai.com/v1" },
    {
      label: "通义千问 Qwen Plus",
      model: "qwen-plus",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    },
    { label: "Kimi Moonshot", model: "moonshot-v1-8k", baseUrl: "https://api.moonshot.cn/v1" },
    {
      label: "智谱 GLM-4-Plus",
      model: "glm-4-plus",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    },
  ],
  anthropic: [
    {
      label: "Claude Sonnet 4",
      model: "claude-sonnet-4-20250514",
      baseUrl: "https://api.anthropic.com",
    },
    {
      label: "Claude 3.5 Haiku",
      model: "claude-3-5-haiku-latest",
      baseUrl: "https://api.anthropic.com",
    },
  ],
};

export function SettingsForm({
  settings,
  defaults,
}: {
  settings: SettingsMap;
  defaults: { extractPrompt: string; analysisPrompt: string };
}) {
  const router = useRouter();
  const [values, setValues] = useState<SettingsMap>(settings);
  const [saving, setSaving] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testReply, setTestReply] = useState("");
  const [logoBusy, setLogoBusy] = useState(false);
  const [vapidBusy, setVapidBusy] = useState(false);
  const [vapidConfirm, setVapidConfirm] = useState(false);
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [modelsBusy, setModelsBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function update(key: string, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (key === "ai.provider" || key === "ai.baseUrl" || key === "ai.apiKey") {
      setModelOptions([]);
    }
  }

  async function loadModels() {
    setModelsBusy(true);
    const result = await apiRequest<{ models?: string[] }>("/api/admin/settings/ai-models", {
      method: "POST",
      body: JSON.stringify({
        provider: values["ai.provider"],
        baseUrl: values["ai.baseUrl"],
        apiKey: values["ai.apiKey"],
      }),
    });
    setModelsBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const models = result.data.models || [];
    setModelOptions(models);
    toast.success(`已读取 ${models.length} 个可用模型`);
  }

  async function saveSection(name: string, keys: string[]) {
    setSaving(name);
    const payload = Object.fromEntries(keys.map((key) => [key, values[key] ?? ""]));
    const result = await apiRequest("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ values: payload }),
    });
    setSaving(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("设置已保存");
    router.refresh();
  }

  async function uploadLogo(file: File) {
    setLogoBusy(true);
    const form = new FormData();
    form.append("file", file);
    const result = await apiRequest<{ url?: string }>("/api/admin/settings/logo", {
      method: "POST",
      body: form,
    });
    setLogoBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (result.data.url) update("site.logo", result.data.url);
    toast.success("Logo 已更新");
    router.refresh();
  }

  async function removeLogo() {
    setLogoBusy(true);
    const result = await apiRequest("/api/admin/settings/logo", { method: "DELETE" });
    setLogoBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    update("site.logo", "");
    toast.success("已恢复默认 Logo");
    router.refresh();
  }

  async function testAI() {
    setTesting(true);
    setTestReply("");
    const result = await apiRequest<{ reply?: string; model?: string }>(
      "/api/admin/settings/ai-test",
      {
        method: "POST",
        body: JSON.stringify({
          provider: values["ai.provider"],
          baseUrl: values["ai.baseUrl"],
          apiKey: values["ai.apiKey"],
          model: values["ai.model"],
        }),
      }
    );
    setTesting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setTestReply(`${result.data.model || values["ai.model"]} 回复：${result.data.reply || "OK"}`);
    toast.success("AI 连接成功");
  }

  async function generateVapid() {
    setVapidBusy(true);
    const result = await apiRequest<{ publicKey?: string }>("/api/admin/settings/vapid", {
      method: "POST",
    });
    setVapidBusy(false);
    setVapidConfirm(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (result.data.publicKey) update("webpush.publicKey", result.data.publicKey);
    toast.success("已生成新的 VAPID 密钥，用户需重新订阅浏览器推送");
    router.refresh();
  }

  const provider = values["ai.provider"] === "anthropic" ? "anthropic" : "openai";
  const presets = AI_PRESETS[provider];

  return (
    <Tabs defaultValue="site">
      <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
        <TabsTrigger value="site">
          <Palette className="mr-1.5 h-4 w-4" /> 站点品牌
        </TabsTrigger>
        <TabsTrigger value="practice">
          <Sparkles className="mr-1.5 h-4 w-4" /> 练习与评分
        </TabsTrigger>
        <TabsTrigger value="ai">
          <Bot className="mr-1.5 h-4 w-4" /> AI 配置
        </TabsTrigger>
        <TabsTrigger value="webpush">
          <BellRing className="mr-1.5 h-4 w-4" /> WebPush
        </TabsTrigger>
        <TabsTrigger value="backup">
          <DatabaseBackup className="mr-1.5 h-4 w-4" /> 数据备份
        </TabsTrigger>
      </TabsList>

      <TabsContent value="site">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">站点品牌</CardTitle>
            <CardDescription>自定义 Logo、名称与副标题，修改后全站立即生效。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-muted">
                {values["site.logo"] ? (
                  <img src={values["site.logo"]} alt="Logo" className="h-full w-full object-cover" />
                ) : (
                  <LogoMark size={56} />
                )}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={logoBusy}
                    onClick={() => fileRef.current?.click()}
                  >
                    {logoBusy ? <Loader2 className="animate-spin" /> : <ImageUp />} 上传 Logo
                  </Button>
                  {values["site.logo"] && (
                    <Button variant="ghost" disabled={logoBusy} onClick={() => void removeLogo()}>
                      <Trash2 /> 恢复默认
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  支持 PNG、JPG、WEBP、SVG、GIF、ICO，不超过 2MB，建议正方形。
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadLogo(file);
                    event.target.value = "";
                  }}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>系统名称</Label>
                <Input
                  value={values["site.name"] || ""}
                  onChange={(event) => update("site.name", event.target.value)}
                  placeholder="QuizForge"
                />
              </div>
              <div className="space-y-2">
                <Label>副标题</Label>
                <Input
                  value={values["site.subtitle"] || ""}
                  onChange={(event) => update("site.subtitle", event.target.value)}
                  placeholder="通用题库与考试系统"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>页脚文案（可选）</Label>
              <Input
                value={values["site.footer"] || ""}
                onChange={(event) => update("site.footer", event.target.value)}
                placeholder="例如：某某公司 · 内部考试平台"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">开放用户自助注册</p>
                <p className="text-xs text-muted-foreground">开启后登录页会显示注册入口</p>
              </div>
              <Switch
                checked={values["site.registration"] === "on"}
                onCheckedChange={(checked) => update("site.registration", checked ? "on" : "off")}
              />
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() =>
                  void saveSection("site", [
                    "site.name",
                    "site.subtitle",
                    "site.logo",
                    "site.footer",
                    "site.registration",
                  ])
                }
                disabled={saving === "site"}
              >
                {saving === "site" ? <Loader2 className="animate-spin" /> : <Save />} 保存站点设置
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="practice">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">练习与评分</CardTitle>
            <CardDescription>
              设置练习默认参数，以及问答题按文本相似度评分的五级阈值与得分。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>练习默认题目数量</Label>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={values["practice.defaultCount"] || "30"}
                  onChange={(event) => update("practice.defaultCount", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>错题掌握阈值</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={values["practice.masteryStreak"] || "3"}
                  onChange={(event) => update("practice.masteryStreak", event.target.value)}
                />
                <p className="text-xs text-muted-foreground">连续答对达到该次数后自动标记为已掌握</p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">选择题选项默认乱序</p>
                <p className="text-xs text-muted-foreground">用户可在练习前自行调整</p>
              </div>
              <Switch
                checked={values["practice.defaultShuffleOptions"] === "true"}
                onCheckedChange={(checked) =>
                  update("practice.defaultShuffleOptions", checked ? "true" : "false")
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">题目默认乱序</p>
                <p className="text-xs text-muted-foreground">
                  开启后每次练习从题库随机抽题，并优先抽取用户做题次数最少的题目
                </p>
              </div>
              <Switch
                checked={values["practice.defaultShuffleQuestions"] !== "false"}
                onCheckedChange={(checked) =>
                  update("practice.defaultShuffleQuestions", checked ? "true" : "false")
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">答完立即显示结果</p>
                <p className="text-xs text-muted-foreground">
                  普通练习中单选与判断题默认作答后自动判题并展示答案与解析，用户可在练习前关闭
                </p>
              </div>
              <Switch
                checked={values["practice.instantFeedback"] !== "false"}
                onCheckedChange={(checked) =>
                  update("practice.instantFeedback", checked ? "true" : "false")
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">练习页显示「AI 解析」按钮</p>
                <p className="text-xs text-muted-foreground">
                  开启后用户可在练习中按需调用 AI 生成当前题解析，生成结果会缓存
                </p>
              </div>
              <Switch
                checked={values["practice.aiAnalysis"] === "true"}
                onCheckedChange={(checked) =>
                  update("practice.aiAnalysis", checked ? "true" : "false")
                }
              />
            </div>

            <div className="rounded-xl border p-4">
              <p className="text-sm font-medium">问答题相似度评分</p>
              <p className="mt-1 text-xs text-muted-foreground">
                系统将用户答案与参考答案比对，得到 0-100 的相似度，按下表换算分数：
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-2 rounded-lg border p-3">
                  <Badge variant="success">优秀</Badge>
                  <div className="space-y-1">
                    <Label className="text-xs">相似度 ≥</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={values["practice.qaExcellentThreshold"] || "85"}
                      onChange={(event) =>
                        update("practice.qaExcellentThreshold", event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">得分为</Label>
                    <Input
                      type="number"
                      min={0}
                      value={values["practice.qaExcellentScore"] || "100"}
                      onChange={(event) => update("practice.qaExcellentScore", event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2 rounded-lg border p-3">
                  <Badge variant="warning">良好</Badge>
                  <div className="space-y-1">
                    <Label className="text-xs">相似度 ≥</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={values["practice.qaGoodThreshold"] || "60"}
                      onChange={(event) => update("practice.qaGoodThreshold", event.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">得分为</Label>
                    <Input
                      type="number"
                      min={0}
                      value={values["practice.qaGoodScore"] || "60"}
                      onChange={(event) => update("practice.qaGoodScore", event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2 rounded-lg border p-3">
                  <Badge variant="soft">中等</Badge>
                  <div className="space-y-1">
                    <Label className="text-xs">相似度 ≥</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={values["practice.qaFairThreshold"] || "40"}
                      onChange={(event) =>
                        update("practice.qaFairThreshold", event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">得分为</Label>
                    <Input
                      type="number"
                      min={0}
                      value={values["practice.qaFairScore"] || "40"}
                      onChange={(event) => update("practice.qaFairScore", event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2 rounded-lg border p-3">
                  <Badge variant="outline">及格</Badge>
                  <div className="space-y-1">
                    <Label className="text-xs">相似度 ≥</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={values["practice.qaPassThreshold"] || "20"}
                      onChange={(event) =>
                        update("practice.qaPassThreshold", event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">得分为</Label>
                    <Input
                      type="number"
                      min={0}
                      value={values["practice.qaPassScore"] || "20"}
                      onChange={(event) => update("practice.qaPassScore", event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2 rounded-lg border p-3">
                  <Badge variant="destructive">待提高</Badge>
                  <p className="text-xs text-muted-foreground">相似度低于及格阈值时</p>
                  <div className="space-y-1">
                    <Label className="text-xs">得分为</Label>
                    <Input
                      type="number"
                      min={0}
                      value={values["practice.qaFailScore"] || "0"}
                      onChange={(event) => update("practice.qaFailScore", event.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() =>
                  void saveSection("practice", [
                    "practice.defaultCount",
                    "practice.defaultShuffleQuestions",
                    "practice.defaultShuffleOptions",
                    "practice.instantFeedback",
                    "practice.aiAnalysis",
                    "practice.masteryStreak",
                    "practice.qaExcellentThreshold",
                    "practice.qaGoodThreshold",
                    "practice.qaFairThreshold",
                    "practice.qaPassThreshold",
                    "practice.qaExcellentScore",
                    "practice.qaGoodScore",
                    "practice.qaFairScore",
                    "practice.qaPassScore",
                    "practice.qaFailScore",
                  ])
                }
                disabled={saving === "practice"}
              >
                {saving === "practice" ? <Loader2 className="animate-spin" /> : <Save />} 保存评分设置
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="ai">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">AI 接口配置</CardTitle>
            <CardDescription>
              兼容 OpenAI 与 Anthropic (Claude) 格式，预置 DeepSeek 等常用模型。用于文档题目提取、图片识别与知识库解析生成。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>接口格式</Label>
                <Select
                  value={provider}
                  onChange={(event) => update("ai.provider", event.target.value)}
                >
                  <option value="openai">OpenAI 兼容 (/chat/completions)</option>
                  <option value="anthropic">Anthropic Claude (/v1/messages)</option>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>快速预置</Label>
                <Select
                  value=""
                  onChange={(event) => {
                    const preset = presets.find((item) => item.label === event.target.value);
                    if (!preset) return;
                    update("ai.model", preset.model);
                    update("ai.baseUrl", preset.baseUrl);
                    toast.success(`已填入 ${preset.label} 的接口地址与模型名`);
                  }}
                >
                  <option value="">选择预置模型…</option>
                  {presets.map((preset) => (
                    <option key={preset.label} value={preset.label}>
                      {preset.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>接口地址 Base URL</Label>
              <Input
                value={values["ai.baseUrl"] || ""}
                onChange={(event) => update("ai.baseUrl", event.target.value)}
                placeholder={provider === "anthropic" ? "https://api.anthropic.com" : "https://api.deepseek.com"}
              />
              <p className="text-xs text-muted-foreground">
                OpenAI 兼容接口请填写包含 /v1 的地址（如 https://api.openai.com/v1）；DeepSeek 可填
                https://api.deepseek.com。
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>API Key</Label>
                <Input
                  type="password"
                  value={values["ai.apiKey"] || ""}
                  onChange={(event) => update("ai.apiKey", event.target.value)}
                  placeholder="sk-..."
                />
              </div>
              <div className="space-y-2">
                <Label>模型名称</Label>
                <div className="flex gap-2">
                  <Input
                    className="flex-1"
                    value={values["ai.model"] || ""}
                    onChange={(event) => update("ai.model", event.target.value)}
                    placeholder="deepseek-chat"
                  />
                  <Button
                    variant="outline"
                    className="shrink-0"
                    onClick={() => void loadModels()}
                    disabled={modelsBusy}
                  >
                    {modelsBusy && <Loader2 className="h-4 w-4 animate-spin" />} 从接口读取
                  </Button>
                </div>
                {modelOptions.length > 0 && (
                  <Select
                    value=""
                    onChange={(event) => {
                      if (event.target.value) update("ai.model", event.target.value);
                    }}
                  >
                    <option value="">从已读取列表选择模型…</option>
                    {modelOptions.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>视觉模型（图片识别用，可选）</Label>
                <Input
                  value={values["ai.visionModel"] || ""}
                  onChange={(event) => update("ai.visionModel", event.target.value)}
                  placeholder="留空则使用上方模型"
                />
                {modelOptions.length > 0 && (
                  <Select
                    value=""
                    onChange={(event) => {
                      if (event.target.value) update("ai.visionModel", event.target.value);
                    }}
                  >
                    <option value="">从已读取列表选择视觉模型…</option>
                    {modelOptions.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
              <div className="space-y-2">
                <Label>Temperature</Label>
                <Input
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={values["ai.temperature"] || "0.2"}
                  onChange={(event) => update("ai.temperature", event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  控制输出随机性：值越低越稳定严谨，越高越发散；题目提取建议 0～0.3
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>题目提取提示词</Label>
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs"
                  onClick={() => update("ai.extractPrompt", defaults.extractPrompt)}
                >
                  恢复默认
                </Button>
              </div>
              <Textarea
                rows={10}
                value={values["ai.extractPrompt"] || ""}
                onChange={(event) => update("ai.extractPrompt", event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>知识库解析提示词</Label>
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs"
                  onClick={() => update("ai.analysisPrompt", defaults.analysisPrompt)}
                >
                  恢复默认
                </Button>
              </div>
              <Textarea
                rows={8}
                value={values["ai.analysisPrompt"] || ""}
                onChange={(event) => update("ai.analysisPrompt", event.target.value)}
              />
            </div>

            {testReply && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
                {testReply}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => void testAI()} disabled={testing}>
                {testing ? <Loader2 className="animate-spin" /> : <RefreshCw />} 测试连接
              </Button>
              <Button
                onClick={() =>
                  void saveSection("ai", [
                    "ai.provider",
                    "ai.baseUrl",
                    "ai.apiKey",
                    "ai.model",
                    "ai.visionModel",
                    "ai.temperature",
                    "ai.extractPrompt",
                    "ai.analysisPrompt",
                  ])
                }
                disabled={saving === "ai"}
              >
                {saving === "ai" ? <Loader2 className="animate-spin" /> : <Save />} 保存 AI 配置
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="webpush">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">浏览器推送 (WebPush)</CardTitle>
            <CardDescription>
              生成 VAPID 密钥后，用户在「个人设置」中订阅，即可接收考试与公告的浏览器推送。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>公钥 Public Key</Label>
              <Input readOnly value={values["webpush.publicKey"] || ""} placeholder="尚未生成" />
            </div>
            <div className="space-y-2">
              <Label>推送联系邮箱 (Subject)</Label>
              <Input
                value={values["webpush.subject"] || ""}
                onChange={(event) => update("webpush.subject", event.target.value)}
                placeholder="mailto:admin@example.com"
              />
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
              重新生成密钥会使现有浏览器订阅全部失效，用户需要重新订阅。建议在正式使用前完成生成。
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setVapidConfirm(true)} disabled={vapidBusy}>
                {vapidBusy ? <Loader2 className="animate-spin" /> : <RefreshCw />} 生成 VAPID 密钥
              </Button>
              <Button
                onClick={() => void saveSection("webpush", ["webpush.subject"])}
                disabled={saving === "webpush"}
              >
                {saving === "webpush" ? <Loader2 className="animate-spin" /> : <Save />} 保存
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="backup">
        <BackupPanel />
      </TabsContent>

      <ConfirmDialog
        open={vapidConfirm}
        onOpenChange={setVapidConfirm}
        title="生成新的 VAPID 密钥？"
        description="现有浏览器推送订阅将全部失效，用户需要重新订阅。"
        confirmText="生成"
        loading={vapidBusy}
        onConfirm={generateVapid}
      />
    </Tabs>
  );
}
