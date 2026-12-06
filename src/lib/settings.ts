import { prisma } from "./db";

export const DEFAULT_EXTRACT_PROMPT = `你是一名专业的题库整理助手。请从用户提供的文档内容或图片中提取所有考试题目，并严格输出 JSON。

输出格式：
{"questions":[{"type":"single|multiple|judge|fill|qa","content":"题干","options":[{"key":"A","text":"选项内容"}],"answer":"A","analysis":"解析","difficulty":1,"tags":["标签"]}]}

规则：
1. 题型判断：只有一个正确答案为 single；多个正确答案为 multiple；判断正误为 judge；有空格需要填写为 fill；简答/论述为 qa。
2. 选择题选项使用 A、B、C、D... 作为 key；判断题 options 为空数组，answer 为 "true" 或 "false"。
3. 多选题 answer 为正确答案 key 的数组，如 ["A","C"]；单选题 answer 为 "A"。
4. 填空题 answer 为按空格顺序排列的答案数组；同一个空有多个可接受答案时用英文竖线 | 分隔。题干中用 ____ 表示空格。
5. 问答题 answer 为参考答案文本。
6. 保留原文中的解析内容到 analysis，没有则为空字符串。
7. 不要杜撰题目；无法识别的题目跳过。
8. 内容尽量保持原文，不要改写题意。
9. 仅输出 JSON，不要输出任何解释或 Markdown 代码块标记。`;

export const DEFAULT_ANALYSIS_PROMPT = `你是一名严谨的题库解析编写助手。用户会提供一道题目及其相关的知识点资料。请仅依据资料内容，为题目撰写简洁、准确的解析，说明正确答案的依据。

要求：
1. 若资料中没有足够信息支撑答案解析，返回 {"analysis":""}，不要输出“未找到、资料不足、无法确定”之类的说明文字；
2. 不要编造资料以外的内容；
3. 解析使用中文，尽量在 150 字以内；
4. 只输出 JSON：{"analysis":"..."}。`;

export const DEFAULT_SETTINGS: Record<string, string> = {
  "site.name": "QuizForge",
  "site.subtitle": "通用题库与考试系统",
  "site.logo": "",
  "site.footer": "",
  "site.registration": "off",

  "practice.defaultCount": "30",
  "practice.defaultShuffleOptions": "true",
  "practice.aiAnalysis": "false",
  "practice.masteryStreak": "3",
  "practice.qaExcellentThreshold": "85",
  "practice.qaGoodThreshold": "60",
  "practice.qaFairThreshold": "40",
  "practice.qaPassThreshold": "20",
  "practice.qaExcellentScore": "100",
  "practice.qaGoodScore": "60",
  "practice.qaFairScore": "40",
  "practice.qaPassScore": "20",
  "practice.qaFailScore": "0",

  "ai.provider": "openai",
  "ai.baseUrl": "https://api.deepseek.com",
  "ai.apiKey": "",
  "ai.model": "deepseek-chat",
  "ai.visionModel": "",
  "ai.temperature": "0.2",
  "ai.extractPrompt": DEFAULT_EXTRACT_PROMPT,
  "ai.analysisPrompt": DEFAULT_ANALYSIS_PROMPT,

  "webpush.publicKey": "",
  "webpush.privateKey": "",
  "webpush.subject": "mailto:admin@example.com",

  "notify.exam_created.title": "新的考试通知",
  "notify.exam_created.content":
    "考试「{examTitle}」已发布，{startText}，时长 {duration} 分钟，总分 {totalScore} 分。题型：{typeText}。",
  "notify.exam_reminder.title": "考试即将开始：{examTitle}",
  "notify.exam_reminder.content":
    "考试「{examTitle}」将于 {startTime} 开始，时长 {duration} 分钟，请提前做好准备。",
  "notify.exam_submitted.title": "考试交卷：{examTitle}",
  "notify.exam_submitted.content": "{userName} 已交卷，得分 {score}/{maxScore}。",
  "notify.exam_finished.title": "考试结束：{examTitle}",
  "notify.exam_finished.content": "考试「{examTitle}」所有考生均已交卷，可前往后台查看成绩统计。",
  "notify.exam_absent.title": "缺考提醒：{examTitle}",
  "notify.exam_absent.content":
    "考试「{examTitle}」已于 {endTime} 结束，共 {absentCount} 人缺考：{absentNames}。",
};

export type SettingsMap = Record<string, string>;

export async function getSettings(): Promise<SettingsMap> {
  const rows = await prisma.systemSetting.findMany();
  const map: SettingsMap = { ...DEFAULT_SETTINGS };
  for (const row of rows) map[row.key] = row.value;
  return map;
}

export async function getSetting(key: string, fallback = ""): Promise<string> {
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  return row?.value ?? DEFAULT_SETTINGS[key] ?? fallback;
}

export async function setSettings(values: Record<string, string>) {
  await prisma.$transaction(
    Object.entries(values).map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      })
    )
  );
}

export interface PublicSettings {
  name: string;
  subtitle: string;
  logo: string;
  footer: string;
}

export async function getPublicSettings(): Promise<PublicSettings> {
  const settings = await getSettings();
  return {
    name: settings["site.name"] || "QuizForge",
    subtitle: settings["site.subtitle"] || "通用题库与考试系统",
    logo: settings["site.logo"] || "",
    footer: settings["site.footer"] || "",
  };
}

export interface AIConfig {
  provider: "openai" | "anthropic";
  baseUrl: string;
  apiKey: string;
  model: string;
  visionModel: string;
  temperature: number;
  extractPrompt: string;
  analysisPrompt: string;
}

export async function getAIConfig(): Promise<AIConfig | null> {
  const s = await getSettings();
  const apiKey = s["ai.apiKey"]?.trim();
  if (!apiKey) return null;
  const provider = s["ai.provider"] === "anthropic" ? "anthropic" : "openai";
  return {
    provider,
    baseUrl:
      s["ai.baseUrl"]?.trim() ||
      (provider === "anthropic" ? "https://api.anthropic.com" : "https://api.openai.com"),
    apiKey,
    model: s["ai.model"]?.trim() || (provider === "anthropic" ? "claude-sonnet-4-20250514" : "gpt-4o-mini"),
    visionModel: s["ai.visionModel"]?.trim() || "",
    temperature: Number(s["ai.temperature"] || "0.2"),
    extractPrompt: s["ai.extractPrompt"] || DEFAULT_EXTRACT_PROMPT,
    analysisPrompt: s["ai.analysisPrompt"] || DEFAULT_ANALYSIS_PROMPT,
  };
}
