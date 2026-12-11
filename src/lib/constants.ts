export const APP_NAME = "QuizForge";
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "0.0.0";
/** 开发者名，可通过 APP_AUTHOR 环境变量覆盖。 */
export const APP_AUTHOR = process.env.APP_AUTHOR?.trim() || "段松博";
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

/** 各题型的默认每题分值，用于按总分自动分配。 */
export const DEFAULT_SECTION_SCORES: Record<QuestionType, number> = {
  single: 2,
  multiple: 3,
  judge: 1,
  fill: 2,
  qa: 5,
};

export interface AutoSectionSetting {
  count: number;
  score: number;
}

/** 以 0.5 分为单位，搜索使总分最接近目标的分值微调方案。 */
function solveScoreDeltas(
  counts: number[],
  baseUnits: number[],
  residual: number,
  maxDelta = 2
): { deltas: number[]; diff: number } {
  let states = new Map<number, { cost: number; deltas: number[] }>();
  states.set(0, { cost: 0, deltas: [] });

  counts.forEach((count, index) => {
    const next = new Map<number, { cost: number; deltas: number[] }>();
    if (count === 0) {
      for (const [sum, state] of states) {
        next.set(sum, { cost: state.cost, deltas: [...state.deltas, 0] });
      }
    } else {
      for (const [sum, state] of states) {
        for (let delta = -maxDelta; delta <= maxDelta; delta++) {
          if (baseUnits[index] + delta < 1) continue;
          const nextSum = sum + delta * count;
          const cost = state.cost + Math.abs(delta);
          const existing = next.get(nextSum);
          if (!existing || cost < existing.cost) {
            next.set(nextSum, { cost, deltas: [...state.deltas, delta] });
          }
        }
      }
    }
    states = next;
  });

  let bestDeltas: number[] | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  let bestCost = Number.POSITIVE_INFINITY;
  for (const [sum, state] of states) {
    const diff = Math.abs(sum - residual);
    if (diff < bestDiff || (diff === bestDiff && state.cost < bestCost)) {
      bestDeltas = state.deltas;
      bestDiff = diff;
      bestCost = state.cost;
    }
  }
  return bestDeltas
    ? { deltas: bestDeltas, diff: bestDiff }
    : { deltas: counts.map(() => 0), diff: Math.abs(residual) };
}

/**
 * 按目标总分自动分配各题型数量与每题分值。
 * 题量按默认分值的权重等比缩放且为整数，分值以 0.5 为最小精度；
 * 通过微调分值（必要时微调题量）尽量让合计恰好等于目标总分。
 */
export function allocateSectionsByTotalScore(
  available: Record<string, number>,
  totalScore: number
): Record<QuestionType, AutoSectionSetting> {
  const result = Object.fromEntries(
    QUESTION_TYPES.map((type) => [type, { count: 0, score: DEFAULT_SECTION_SCORES[type] }])
  ) as Record<QuestionType, AutoSectionSetting>;

  const targetUnits = Math.max(0, Math.round((Number(totalScore) || 0) * 2));
  if (targetUnits === 0) return result;

  const caps = QUESTION_TYPES.map((type) =>
    Math.max(0, Math.min(Math.trunc(available[type] || 0), AUTO_COUNT_CAPS[type]))
  );
  const activeTypes = caps.filter((count) => count > 0).length;
  if (activeTypes === 0) return result;

  const targetPoints = targetUnits / 2;
  const baseFullScore = QUESTION_TYPES.reduce(
    (sum, type, index) => sum + caps[index] * DEFAULT_SECTION_SCORES[type],
    0
  );
  const scale = baseFullScore > 0 ? targetPoints / baseFullScore : 0;
  const keepAllTypes = targetPoints >= activeTypes * 0.5;

  let counts: number[] = caps.map((cap, index) => {
    if (cap === 0) return 0;
    let count = Math.round(cap * scale);
    if (keepAllTypes) count = Math.max(1, count);
    return Math.min(cap, Math.max(0, count));
  });
  if (counts.reduce((sum, count) => sum + count, 0) === 0) {
    const first = caps.findIndex((cap) => cap > 0);
    if (first >= 0) counts[first] = 1;
  }

  const calculate = (currentCounts: number[]) => {
    const weightTotal = QUESTION_TYPES.reduce(
      (sum, type, index) => sum + currentCounts[index] * DEFAULT_SECTION_SCORES[type],
      0
    );
    const baseUnits = QUESTION_TYPES.map((type, index) =>
      currentCounts[index] > 0 && weightTotal > 0
        ? Math.max(1, Math.round((targetUnits * DEFAULT_SECTION_SCORES[type]) / weightTotal))
        : 0
    );
    const units = currentCounts.reduce((sum, count, index) => sum + count * baseUnits[index], 0);
    return { baseUnits, residual: targetUnits - units };
  };

  const initial = calculate(counts);
  let baseUnits = initial.baseUnits;
  let deltas = solveScoreDeltas(counts, baseUnits, initial.residual);
  if (deltas.diff !== 0) {
    deltas = solveScoreDeltas(counts, baseUnits, initial.residual, 20);
  }

  // 分值无法凑整时，尝试微调某个题型的数量后重新计算
  if (deltas.diff !== 0) {
    const candidates: Array<{ counts: number[]; deltas: number[] }> = [];
    QUESTION_TYPES.forEach((_, index) => {
      for (const delta of [1, -1, 2, -2, 3, -3, 4, -4]) {
        const nextCount = counts[index] + delta;
        if (nextCount < 0 || nextCount > caps[index]) continue;
        const nextCounts = [...counts];
        nextCounts[index] = nextCount;
        const nextBase = calculate(nextCounts);
        const solution = solveScoreDeltas(nextCounts, nextBase.baseUnits, nextBase.residual, 20);
        if (solution.diff === 0) candidates.push({ counts: nextCounts, deltas: solution.deltas });
      }
    });
    if (candidates.length > 0) {
      candidates.sort(
        (a, b) =>
          a.counts.reduce((sum, value, index) => sum + Math.abs(value - counts[index]), 0) -
          b.counts.reduce((sum, value, index) => sum + Math.abs(value - counts[index]), 0)
      );
      counts = candidates[0].counts;
      baseUnits = calculate(counts).baseUnits;
      deltas = { deltas: candidates[0].deltas, diff: 0 };
    }
  }

  QUESTION_TYPES.forEach((type, index) => {
    const count = counts[index];
    if (count === 0) return;
    const units = Math.max(1, baseUnits[index] + (deltas.deltas[index] || 0));
    result[type] = { count, score: units / 2 };
  });
  return result;
}

export const MODE_LABELS: Record<string, string> = {
  recite: "背题模式",
  practice: "普通练习",
  mock: "模拟考试",
  exam: "正式考试",
};

export const CHANGELOG = [
  {
    version: "1.9.19",
    date: "2026-12-11",
    changes: [
      "通知新增“紧急”级别：管理员发布紧急系统公告后，用户端以强提醒弹窗展示，倒计时 10 秒结束前无法确认或关闭",
      "通知中心与工作台为紧急通知增加醒目标识",
      "为题目质检的解析结论提取与质量检查逻辑补充 Vitest 单元测试",
    ],
  },
  {
    version: "1.9.18",
    date: "2026-12-11",
    changes: [
      "题目质检新增“答案与解析不一致”检测与快捷筛选：解析结论与题库答案冲突时给出标识，便于管理员快速定位并人工确认",
    ],
  },
  {
    version: "1.9.17",
    date: "2026-12-10",
    changes: [
      "修复多选题解析中“A、B、C”“答案为AB”“故排除C、D”等列举、连写字母未随选项乱序映射，导致解析与正确答案矛盾的问题",
    ],
  },
  {
    version: "1.9.16",
    date: "2026-12-10",
    changes: ["练习与考试结果页新增“全部题目 / 只看错题”快捷筛选，方便快速定位答错的题目"],
  },
  {
    version: "1.9.15",
    date: "2026-12-10",
    changes: [
      "选项乱序后，解析中引用的选项字母会自动映射为当前展示的字母，避免“故选 B”与实际选项对不上",
      "练习判题后正确展示题目解析（此前可能只显示“暂无解析”）",
      "AI 解析提示词要求直接引用选项内容、不使用选项字母指代答案",
    ],
  },
  {
    version: "1.9.14",
    date: "2026-12-10",
    changes: [
      "修复侧边栏与关于页版本号未随发布更新：版本号改为构建时自动读取 package.json",
    ],
  },
  {
    version: "1.9.13",
    date: "2026-12-10",
    changes: [
      "练习操作区合并为一行，上一题、下一题、检查答案、收藏、纠错集中展示，下一题不再固定在页面右下角",
      "移除重复的回答结果框，判题状态与相似度合并显示在题目顶部，正确答案与解析仍在题目下方展示",
      "即时反馈仅对单选题、判断题生效，多选、填空、问答题需手动点击检查答案",
    ],
  },
  {
    version: "1.9.12",
    date: "2026-12-10",
    changes: [
      "练习开启即时反馈后，判题结果区域新增「下一题 / 提交练习」按钮，大屏下无需再移动到页面右下角",
      "移动端该按钮自动占满整行，便于点按",
    ],
  },
  {
    version: "1.9.11",
    date: "2026-12-09",
    changes: [
      "容器默认时区改为 Asia/Shanghai，修复日志与操作记录时间偏差",
      "支持通过 PUID / PGID 指定容器运行用户，避免宿主机数据文件所有者不正确",
      "系统设置中的页脚文案现在会显示在登录页与页面底部",
      "AI 配置中模型名称输入框与 API Key 对齐，Temperature 增加用途说明",
      "统一练习设置中的开关图标与说明文案",
    ],
  },
  {
    version: "1.9.10",
    date: "2026-12-09",
    changes: [
      "普通练习新增「答完立即显示结果」：每题作答后自动判题并展示答案与解析，可在练习设置与系统设置中开关",
      "题目乱序改为默认开启，默认练习不再固定抽取题库前 30 道",
      "抽题时优先选择用户做题次数最少的题目，同频次内随机抽取",
    ],
  },
  {
    version: "1.9.9",
    date: "2026-12-09",
    changes: [
      "修复恢复备份后数据库连接超时（P1008）、登录报错的问题",
      "生产环境复用同一个 Prisma 客户端，恢复时原子替换数据库并重新应用 WAL 与忙等待设置",
      "恢复完成后校验数据库可读，失败时直接返回错误而不是假成功",
    ],
  },
  {
    version: "1.9.8",
    date: "2026-12-09",
    changes: [
      "管理后台新增「练习与考试记录」页，可查看全部用户的练习与考试整体情况",
      "记录包含用户、题库/考试、题型数量、成绩、开始与结束时间、用时，以及练习中/考试中/已完成状态",
    ],
  },
  {
    version: "1.9.7",
    date: "2026-12-09",
    changes: [
      "登录页输入框改为非受控输入，修复移动端输入一个字符后输入法键盘收起的问题",
      "登录页作者标识由 Author 改为 Developer",
      "开发者名支持 APP_AUTHOR 环境变量配置，docker-compose 已补充该变量",
    ],
  },
  {
    version: "1.9.6",
    date: "2026-12-09",
    changes: [
      "修复题库列表页与详情页授权人数显示为 0 的问题，分组授权内的用户计入覆盖人数",
      "题库授权覆盖人数与创建考试统计口径统一：按全部启用账号统计，修正合计覆盖人数少一人的问题",
    ],
  },
  {
    version: "1.9.5",
    date: "2026-12-09",
    changes: [
      "用户批量导入支持指定默认分组，导入的账号统一加入所选分组",
    ],
  },
  {
    version: "1.9.4",
    date: "2026-12-09",
    changes: [
      "导入解析层强制剥离题干内嵌答案：括号中的选项字母、选项原文与判断题 √/× 会被移除，不再依赖 AI 提示词自觉遵守",
      "选择题题干空位统一样式为（ ），消除下划线、空括号、括号带答案三种形态混用",
      "修复历史题库中题干内嵌答案与空位样式不一致的数据，并重算题目指纹",
    ],
  },
  {
    version: "1.9.3",
    date: "2026-12-09",
    changes: [
      "修复移动端学情分析底部两个卡片过宽导致的页面横向滚动",
      "修复移动端打开侧边栏后菜单无法上下滑动的问题",
      "补齐 favicon.ico、Web App Manifest 与通知图标，移动端图标统一使用蓝色 Logo",
    ],
  },
  {
    version: "1.9.2",
    date: "2026-12-09",
    changes: [
      "修复移动端站点图标显示为白色或空白的问题，新增蓝色 PNG 图标（192/512）与 Apple Touch 图标",
      "登录页移除「开源通用题库与考试系统」文案，作者标识改为 Author",
      "创建考试与题库授权支持分组/用户联动去重：勾选分组后组内用户自动计入并禁止重复勾选，人数按去重后统计",
      "同步补全 1.9.0、1.9.1 版本更新记录",
    ],
  },
  {
    version: "1.9.1",
    date: "2026-12-08",
    changes: [
      "修复管理后台页面跳转偶发无响应：后台菜单与考试详情改用原生导航，考试列表查询收敛",
      "创建考试弹窗的题库、分组与用户选项改为打开时按需加载，降低考试列表首屏查询压力",
      "修复 Tabs 点击后出现蓝色焦点轮廓，保留键盘操作时的可见焦点",
      "优化练习与考试上下题切换动画，消除切换闪烁",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-08",
    changes: [
      "AI 设置支持读取服务商模型列表并直接选择，无需手动填写模型名",
      "用户管理支持批量导入账号",
      "侧边栏导航增加兜底处理，偶发跳转失败时可自动恢复",
      "首页、题库与考试页面新增加载骨架和错误恢复界面",
    ],
  },
  {
    version: "1.8.1",
    date: "2026-12-07",
    changes: [
      "模拟考试支持键盘快捷键（数字 1-4 选择选项、Enter 下一题）；模拟考试与正式考试均可答题后自动切换，答题页顶栏可随时开关",
      "审计日志、学情分析与知识库文档的筛选下拉统一为系统自定义下拉样式",
      "系统设置的数据备份独立为单独标签页，不再显示在其他设置页下方",
      "修正练习与评分设置中错题掌握阈值与其他输入项的对齐",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-07",
    changes: [
      "错题本新增掌握度与专项练习：连续答对 N 次自动标记为已掌握并移出默认范围，答错重新计数；可按当前筛选结果一键组卷",
      "新增学情分析：题目正确率排行、试题区分度（前 27% 与后 27%）、用户与分组薄弱题型、练习与考试成绩趋势",
      "新增 AI 出题与题目质检：基于知识库资料生成新题并自动校验、去重后入库；质检可发现重复题目、答案冲突、解析缺失与选项异常",
      "正式考试新增本机答案暂存与断线续考，自动保存状态实时可见；记录切屏、退出全屏、断网等行为，管理员可查看每位考生的切屏次数",
      "新增每日一练与连续打卡：按学习计划每天推送固定题量，优先复习到期错题，完成后自动累计连续天数",
      "新增题库管理员角色与审计日志：题库可单独授权给题库管理员；导入、批量删除、清空解析、用户与设置变更等敏感操作全程留痕",
      "新增题库导出与导入：题库信息、题目与知识文档打包为 ZIP，可在其他实例恢复为新题库",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-06",
    changes: [
      "练习与考试作答支持键盘快捷键：数字 1-4 选择选项，Enter 下一题",
      "题库题目列表支持题干搜索、按标签与难度筛选，并支持批量添加、移除或覆盖标签",
      "新增考试开始前 30 分钟提醒与考试结束后缺考汇总提醒，可在自动通知规则中配置渠道",
      "移动端答题卡改为侧边抽屉，跳题后自动关闭，腾出更多答题空间",
      "通知配置新增「通知文案」，考试相关事件的标题与内容支持变量自定义",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-06",
    changes: [
      "AI 题目提取与解析改为后台任务：实时进度、失败计数，离开页面或刷新后自动恢复，不再受单次请求超时限制",
      "知识库解析新增出处标注：记录文档名与段落位置，练习页展示「依据：《文档》第 N 段」并可溯源",
      "大题库练习改为分页加载，每页 40 题，取消 500 题上限后仍可快速进入并边练边加载",
      "系统设置新增数据备份与恢复：一键下载数据库快照与上传文件，上传备份包即可还原",
      "SQLite 启用 WAL 日志模式与忙等待，降低并发读写锁冲突",
      "CI 增加构建门禁与镜像冒烟测试，构建或启动失败时阻止镜像发布",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-06",
    changes: [
      "选项乱序改为真正的乱序：选项内容随机重排后重新按 A、B、C、D 编号，正确答案字母同步映射",
      "练习、模拟考试与考试统一使用新的乱序逻辑，选中值与判分仍按原始选项，统计与错题记录不受影响",
      "考试与模拟考试的“选项乱序”开关真正生效，考试按考生固定顺序，作答页与结果页顺序一致",
      "数据库结构不变，历史练习与成绩记录保持兼容",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-04",
    changes: [
      "题库解析管理新增范围选择：可补全缺失/可疑解析，或全量重新解析并覆盖旧结果",
      "新增一键清空全部解析、清空可疑解析（含“未包含、无法依据、仅提供、仅给出、仅包含、缺乏足够”等字眼）",
      "练习页「AI 解析」改为管理员开关控制，默认关闭，可在系统设置中开启",
      "知识库解析生成新增依据不足过滤与唯一进度统计，避免写入伪解析和重复计数",
      "支持在首页最近练习中删除未完成的进行中记录",
      "登录页文案调整，侧边栏「关于系统」样式与菜单项统一",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-03",
    changes: [
      "练习答题新增「答题后自动切换」开关：单选/判断答完自动跳题，多选停止作答 5 秒后跳题，填空/简答保持手动",
      "练习设置支持选择题型，未选题型不参与抽取",
      "取消单次练习 500 题上限，最多可按所选题型的全部可用题量练习",
      "AI 生成解析改为连续批量生成：3 题并发、自动循环处理剩余题目并实时显示进度，不再每次只生成几条",
      "侧边栏折叠按钮移至侧边栏右边界与顶栏底边交界处",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-03",
    changes: [
      "AI 题目提取改为按题目边界分段并行识别，长文档等待时间显著缩短，单段失败不再丢失全部结果",
      "修复网页 favicon 不显示，新增默认站点图标",
      "题目导入、AI 提取与知识文档上传支持直接拖拽文件",
      "问答题相似度评分新增「中等」「及格」两档阈值与得分",
      "模拟考试与正式考试新增目标总分设置，按总分自动分配各题型整数题量与 0.5 分精度分值",
    ],
  },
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
  exam_reminder: "考试开始前提醒",
  exam_submitted: "考生交卷",
  exam_finished: "考试全部交卷",
  exam_absent: "缺考提醒",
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
