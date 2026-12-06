# QuizForge · 通用题库与考试系统

QuizForge 是一套开源、可自定义品牌的多用户题库练习与考试系统，适合企业、部门、学校或团队搭建内部题库、日常练习、模拟考试与正式考试。开箱即用，支持 Docker 部署与多架构镜像。

- 作者：段松博
- 仓库：<https://github.com/xushier/quizforge>
- 版本：1.7.0
- 许可：MIT

## 功能特性

- **自定义品牌**：系统名称、副标题、页脚与 Logo 均可后台修改，默认提供试卷风格 Logo。
- **多用户与分组**：管理员可创建用户、分组、重置密码、停用账号；题库可按分组授权，也可单独授权给指定用户（优先于分组，适合补考等场景）。
- **五类题型**：单选题、多选题、判断题、填空题、问答题。
- **多种录入方式**：
  - Excel / CSV / TXT 模板导入，可下载标准模板；
  - 手动逐题录入；
  - 上传 PDF、Word、TXT、Excel、CSV、图片，调用已配置的 AI 自动提取题目。
- **追加合并导入**：重复题目自动合并并提示数量；题干相同但答案不同的题目可逐条确认或批量选择保留新/旧。
- **派生题**：可将选择题选项转为判断题/填空题，或将判断题关键词挖空转为选择题；父题修改后派生题自动同步。
- **练习模式**：
  - 背题模式：直接显示答案与解析；
  - 普通模式：答题后检查答案；
  - 可配置题目顺序（正常/乱序）、题目数量、选项是否乱序；
  - 支持键盘快捷键：数字 1-4 选择选项，Enter 切换下一题；
  - 问答题按文本相似度三级评分，阈值与分值后台可调。
- **模拟考试**：多题库组卷、按题型设置数量与分值、自动计算总分、限时、全屏、倒计时、答题卡、标记、收藏、纠错、提前交卷；支持键盘作答，移动端答题卡为侧边抽屉。
- **正式考试**：支持立即开始或预约时间、指定分组/用户参与、参与通知、交卷进度、成绩排名与 Excel 导出；开始前 30 分钟自动提醒考生，结束后向管理员汇总缺考人员。
- **题库管理**：题干关键词搜索，按标签与难度筛选，支持选中多题批量添加、移除或覆盖标签。
- **错题本**：普通练习、模拟考试、正式考试中的错题自动进入错题本（未答题目不入），记录来源模式与时间，答错次数徽章，≥3 次标记为高频错题。
- **知识库解析**：为题库上传知识文档，AI 依据资料为题目生成解析，找不到依据的题目留空；解析会记录出处文档与段落位置，练习时可溯源查看。
- **后台任务**：AI 题目提取与解析在服务端后台运行，实时显示进度，离开页面或刷新后自动恢复，避免大文档长任务超时。
- **大题库练习**：练习题目分页加载，每页 40 题，取消题量上限后仍可快速进入并边练边加载。
- **通知体系**：站内通知 + 企业微信机器人、钉钉、飞书、Telegram、ntfy、通用 Webhook、浏览器 WebPush；可配置「创建考试 / 考试开始前提醒 / 考生交卷 / 全部交卷 / 缺考提醒」自动通知，并可在「通知文案」中自定义标题与内容。
- **界面体验**：移动端自适应，明亮/暗黑/自动模式，8 种主题色。

## 技术栈

Next.js 15（App Router）· React 19 · TypeScript · Tailwind CSS · Prisma · SQLite · Radix UI · pdf-parse / mammoth / ExcelJS / PapaParse · web-push

## 快速开始（Docker，推荐）

```bash
docker run -d \
  --name quizforge \
  -p 3000:3000 \
  -v quizforge-data:/app/data \
  -e ADMIN_USERNAME=admin \
  -e ADMIN_PASSWORD=admin123 \
  --restart unless-stopped \
  ghcr.io/xushier/quizforge:latest
```

访问 <http://localhost:3000>，使用 `admin / admin123` 登录，并立即在「个人设置」中修改密码。

镜像支持 `linux/amd64` 与 `linux/arm64`。版本镜像可使用 `ghcr.io/xushier/quizforge:1.7.0`。

### Docker Compose

```bash
cp .env.example .env
# 修改 .env 中的管理员密码后启动
docker compose up -d
```

`docker-compose.yml` 默认将数据持久化到命名卷 `quizforge-data`（数据库与上传文件均位于容器内 `/app/data`）。容器启动时会自动执行 `prisma db push` 同步数据库结构，可通过 `RUN_DB_PUSH=false` 关闭。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | `file:/app/data/quizforge.db` | SQLite 数据库地址 |
| `ADMIN_USERNAME` | `admin` | 首次启动创建的管理员账号 |
| `ADMIN_PASSWORD` | `admin123` | 首次启动创建的管理员密码，仅首次生效 |
| `COOKIE_SECURE` | `0` | 通过 HTTPS 访问时设为 `1` |
| `UPLOAD_DIR` | `data/uploads` | 上传文件目录 |
| `RUN_DB_PUSH` | `true` | 容器启动时自动同步数据库结构 |
| `TZ` | `Asia/Shanghai` | 容器时区 |

> 首次登录后请及时修改管理员密码；生产环境建议通过 HTTPS 反向代理访问并设置 `COOKIE_SECURE=1`。

## 本地开发

```bash
npm install
cp .env.example .env
npx prisma db push
npm run dev
```

默认访问 <http://localhost:3000>。首次请求会自动初始化管理员账号、默认设置与通知规则。

生产部署请使用 Docker 或 Docker Compose（镜像基于 Next.js standalone 构建）。本地开发预览使用 `npm run dev` 即可；如需在本地验证生产构建，可执行 `npm run build`，静态资源与 standalone 运行方式请参考 Dockerfile。

## 题库导入格式

在「题库管理 → 导入题目」页面可下载 Excel / CSV / TXT 模板。表头如下：

| 题型 | 题干 | 选项A-F | 答案 | 解析 | 难度 | 标签 |
| --- | --- | --- | --- | --- | --- | --- |
| 单选题 | 必填 | 至少两个选项 | `A` | 可选 | 1/2/3 | 逗号分隔 |
| 多选题 | 必填 | 至少两个选项 | `A,B,C` 或 `ABC` | 可选 | 1/2/3 | 逗号分隔 |
| 判断题 | 必填 | 留空 | `正确`/`错误`、`true`/`false` | 可选 | 1/2/3 | 逗号分隔 |
| 填空题 | 用 `____` 表示空 | 留空 | 多空用 `\|\|\|` 分隔；同一空多个可接受答案用 `\|` 分隔 | 可选 | 1/2/3 | 逗号分隔 |
| 问答题 | 必填 | 留空 | 参考答案文本 | 可选 | 1/2/3 | 逗号分隔 |

TXT 模板采用分块格式：

```text
=== 单选题 ===
以下哪一项是公司信息安全的第一责任人？
A. 全体员工
B. 信息部门负责人
C. 公司主要负责人
D. 行政人员
答案：C
解析：公司主要负责人对信息安全负全面领导责任。
难度：1
标签：信息安全,管理制度
---
=== 判断题 ===
员工可以将公司内部资料上传到个人网盘长期保存。
答案：错误
---
```

导入后所有题目都会标准化入库。重复导入时采用追加合并策略：完全相同的题目合并，题干相同但答案不同的题目会提示冲突，可逐条或批量选择保留新/旧。

## AI 配置

在「系统设置 → AI 配置」中填写接口信息：

- **接口格式**：OpenAI 兼容（`/chat/completions`）或 Anthropic Claude（`/v1/messages`）；
- **预置模型**：DeepSeek、OpenAI、通义千问、Kimi、智谱 GLM、Claude 等，可直接选择自动填入地址与模型名；
- **API Key**：必填；
- **视觉模型**：图片题目识别/OCR 使用，留空则使用主模型；
- **提示词**：题目提取提示词与知识库解析提示词均已预置，可按需修改并一键恢复默认。

AI 用于：文档/图片题目提取、图片知识文档 OCR、依据知识库生成题目解析。

## 通知渠道

在「通知配置」中创建渠道并绑定自动通知规则：

- 企业微信群机器人（Webhook）
- 钉钉机器人（Webhook，可选加签）
- 飞书机器人（Webhook，可选签名校验）
- Telegram Bot（Token + Chat ID）
- ntfy（服务器地址 + 主题 + 可选 Token）
- 通用 Webhook（POST JSON：`{ title, content, text }`）
- 浏览器 WebPush（需在「系统设置 → WebPush」生成 VAPID 密钥，用户自行订阅）

支持的事件：创建正式考试、考生交卷、考试全部交卷。也可发布系统公告时手动选择渠道推送。

## 数据与备份

容器内 `/app/data` 包含：

- `quizforge.db`：SQLite 数据库；
- `uploads/`：上传的 Logo、知识文档等文件。

系统内置备份与恢复：管理员进入「系统设置 → 数据备份」，可一键下载包含数据库快照与上传文件的 `tar.gz` 备份包；上传备份包即可还原（会覆盖当前数据库与上传文件，操作前建议先下载一份当前备份）。数据库使用 SQLite WAL 模式，备份时通过 `VACUUM INTO` 生成一致性快照。

也可在容器外直接备份数据卷：

```bash
docker run --rm -v quizforge-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/quizforge-backup.tar.gz -C /data .
```

## 构建多架构镜像

GitHub Actions 工作流 `.github/workflows/docker.yml` 只在推送 `v*` 版本标签时构建一次，并推送 `linux/amd64` 与 `linux/arm64` 镜像到 GHCR：

- `v1.7.0` 标签：同一次构建同时产出 `latest` 与 `1.7.0` 两个镜像标签，不会重复构建；构建前会先执行类型检查与生产构建，镜像启动后还会做 `/login` 冒烟测试。
- arm64 的依赖安装、Prisma 生成与 `next build` 均在构建平台原生交叉完成，不在 QEMU 下执行；QEMU 仅用于最终镜像内少量 `apk`/用户初始化的组装步骤。

本地构建：

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t quizforge:latest --push .
```

## 目录结构

```text
src/
  app/
    (app)/            用户端与管理端页面
    api/              REST API（题库、练习、考试、通知、设置等）
  components/         通用 UI 与业务组件
  lib/                认证、权限、AI、导入解析、评分、通知等核心逻辑
prisma/schema.prisma  数据模型
public/sw.js          Service Worker（WebPush）
```

## 常见问题

**忘记管理员密码？**
若还有其他管理员，可登录后重置；否则可在数据库中重置，或删除数据卷重新初始化（会丢失数据）。

**AI 提取失败？**
先点击「测试连接」确认接口地址、Key 与模型名正确；OpenAI 兼容接口的 Base URL 通常需要包含 `/v1`。图片识别需要模型支持视觉能力。

**浏览器推送收不到？**
需使用 HTTPS（localhost 除外），并在「系统设置 → WebPush」生成 VAPID 密钥后，由用户在个人设置中订阅。

**图片/PDF 无法解析？**
PDF 仅支持文本型 PDF；扫描件请使用图片方式交由 AI 识别。`.doc` 请先另存为 `.docx`，`.xls` 请另存为 `.xlsx`。

## 关于

QuizForge 由段松博开发并开源，欢迎提交 Issue 与 Pull Request。

- GitHub：<https://github.com/xushier/quizforge>
- 许可：MIT
