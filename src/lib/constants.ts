export const APP_NAME = "QuizForge";
export const APP_VERSION = "1.1.0";
export const APP_AUTHOR = "段松博";
export const APP_REPO = "https://github.com/xushier/quizforge";
export const APP_DESCRIPTION = "通用题库与考试系统";

export type QuestionType = "single" | "multiple" | "judge" | "fill" | "qa";

export const QUESTION_TYPES: QuestionType[] = ["single", "multiple", "judge", "fill", "qa"];

export const TYPE_LABELS: Record<QuestionType, string> = {
  single: "单选题",
  multiple: "多选题",
  judge: "判断题",
  fill: "填空题",
  qa: "问答题",
};

export const TYPE_SHORT_LABELS: Record<QuestionType, string> = {
  single: "单选",
  multiple: "多选",
  judge: "判断",
  fill: "填空",
  qa: "问答",
};

export const TYPE_ORDER: Record<QuestionType, number> = {
  single: 0,
  multiple: 1,
  judge: 2,
  fill: 3,
  qa: 4,
};

export const TYPE_COLORS: Record<QuestionType, string> = {
  single: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  multiple: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  judge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  fill: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  qa: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export const DIFFICULTY_LABELS: Record<number, string> = {
  1: "简单",
  2: "中等",
  3: "困难",
};

/** 自动分配题量时各题型的参考上限，实际取题库可用量与上限的较小值。 */
export const AUTO_COUNT_CAPS: Record<QuestionType, number> = {
  single: 40,
  multiple: 20,
  judge: 20,
  fill: 10,
  qa: 5,
};

/** 依据所选题库的可用题量，为各题型自动分配一个合理的数量。 */
export function autoSectionCounts(available: Record<string, number>): Record<QuestionType, number> {
  return Object.fromEntries(
    QUESTION_TYPES.map((type) => [type, Math.min(available[type] || 0, AUTO_COUNT_CAPS[type])])
  ) as Record<QuestionType, number>;
}

export const MODE_LABELS: Record<string, string> = {
  recite: "背题模式",
  practice: "普通练习",
  mock: "模拟考试",
  exam: "正式考试",
};

export const CHANGELOG = [
  {
    version: "1.1.0",
    date: "2026-12-03",
    changes: [
      "模拟考试与正式考试新增防作弊开关：开启后全屏并隐藏侧边栏/顶栏，关闭时保留导航并自动折叠侧边栏",
      "考试与模拟考试进入后自动全屏，并按所选题库的可用题量自动分配各题型数量",
      "侧边栏支持折叠为图标栏，折叠状态自动记忆",
      "左下角「关于系统」入口更醒目，版本信息与更新记录同步维护",
      "输入框、下拉框聚焦态改为浅色半透明主题色加宽描边",
      "全站下拉选择与日期时间选择升级为统一的现代化组件",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-12-02",
    changes: [
      "首个正式版本：题库管理、题目录入/导入/AI 提取、派生题、知识库解析",
      "练习（普通/背题）、模拟考试、正式考试、成绩统计与导出",
      "多用户与分组、题库可见性授权、收藏、纠错、错题本",
      "多渠道通知（Webhook、企业微信、钉钉、飞书、Telegram、ntfy、WebPush）",
      "明暗主题与 8 种主题色、移动端自适应、Docker 多架构部署",
    ],
  },
];

export const QUESTION_TYPE_HINTS: Record<QuestionType, string> = {
  single: "每题只有一个正确选项",
  multiple: "每题有两个或以上正确选项",
  judge: "判断陈述正确或错误",
  fill: "题干中用 ____ 表示需要填写的空",
  qa: "按参考答案要点人工/相似度评分",
};

export const EXAM_EVENT_LABELS: Record<string, string> = {
  exam_created: "创建正式考试",
  exam_submitted: "考生交卷",
  exam_finished: "考试全部交卷",
};

export const CHANNEL_LABELS: Record<string, string> = {
  webpush: "浏览器推送 (WebPush)",
  webhook: "通用 Webhook",
  wecom: "企业微信群机器人",
  dingtalk: "钉钉机器人",
  feishu: "飞书机器人",
  telegram: "Telegram",
  ntfy: "ntfy",
};

export const THEME_COLORS = [
  { key: "blue", label: "海蓝", color: "#2563eb" },
  { key: "violet", label: "紫罗兰", color: "#7c3aed" },
  { key: "emerald", label: "翡翠", color: "#059669" },
  { key: "orange", label: "暖橙", color: "#ea580c" },
  { key: "rose", label: "玫瑰", color: "#e11d48" },
  { key: "cyan", label: "青碧", color: "#0891b2" },
  { key: "amber", label: "琥珀", color: "#d97706" },
  { key: "indigo", label: "靛蓝", color: "#4f46e5" },
] as const;
