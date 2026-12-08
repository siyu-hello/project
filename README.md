# 校园活动平台 · 积分与文创兑换

## 项目文档与团队

[项目决策记录](decision-log.md)汇总业务规则与技术取舍，[项目复盘](retrospective.md)记录项目度量和规划深度对照实验。

### 四人分工

小组按具体任务交叉分工，每位成员均承担需求与设计、前后端实现、测试和交付工作。任务结合业务复杂度分配，跨模块接口由相关成员共同联调，代码与验收结果交叉检查。

| 成员 | 具体工作内容 |
|---|---|
| 2601020028 王晨曦 | 梳理活动发布与审核需求，编写对应故事及验收条件；设计活动与审核记录字段；实现发布、编辑接口和后台审核页面，完善小程序活动列表；编写活动校验与可见性测试；整理需求文档、决策记录并参与实验 X 的操作记录 |
| 2601020023 徐斯雨 | 梳理报名冲突、名额与取消规则，参与架构及事务方案设计；实现报名接口、取消后的名额释放和后台报名信息展示，完善小程序报名记录页；执行末位名额并发测试与跨端联调；整理迁移和启动步骤，参与实验 Y 的操作记录 |
| 2601027154 林川晴 | 明确签到签退、志愿时长与禁报规则，设计签到记录和处罚计算流程；实现动态码校验、时长结算及后台码展示，完善小程序扫码与账本页面；编写窗口边界、重复入账和禁报测试；维护项目上下文，汇总实验指标并计算规划收益 |
| 2601027153 李玲语 | 梳理账号权限、礼品兑换与核销流程，设计订单状态及库存约束；实现兑换与过期返还逻辑、后台礼品和核销页面，完善小程序登录及订单展示；组织权限、兑换幂等和全流程回归；整理复盘报告、演示数据与录屏，完成对照实验 |

### AI 使用声明

本项目开发使用 Codex 和 DeepSeek Harness 辅助需求分析、方案讨论、代码实现、问题排查及文档整理。小组负责确定业务需求、评审架构与实现方案、检查代码并完成测试验收，对最终交付结果负责。

## 与 BMAD 智能体的交互过程

项目通过 Codex 和 DeepSeek Harness 开展人机协作，BMAD 提供需求、架构、故事拆分和实施评审的工作流。交互以“提出业务场景 → 智能体追问和给出方案 → 小组明确规则并评审 → 更新产物 → 进入下一阶段”为主线。下表依据仓库产物梳理各阶段的输入、讨论重点与输出；工作流名称与项目内 `_bmad/bmm/module-help.csv` 保持一致。

| 阶段与工作流 | 小组提供的输入与反馈 | 智能体协作内容 | 项目产物 |
|---|---|---|---|
| 问题分析：`bmad-product-brief` | 提出校园活动管理、签到统计及积分兑换场景，明确学生、发布者、管理员和核销员的需要 | 梳理问题、用户、成功度量和范围边界 | `_bmad-output/planning-artifacts/product-brief.md` |
| 需求细化：`bmad-prd` | 明确报名资格、时间冲突、签到窗口、积分与时长分立及订单有效期等规则 | 将场景转为 FR 编号需求、NFR 和可检查的验收条件，并开展需求质量评审 | `PRD.md`、`review-prd-quality.md`，位于 planning-artifacts |
| 方案讨论：`bmad-architecture` | 围绕余额来源、名额并发、兑换事务、动态码和权限边界比较备选方案 | 给出架构取舍及理由，将跨模块一致性要求记入 AD-1～AD-6 | `_bmad-output/planning-artifacts/architecture.md` |
| 任务拆分：`bmad-create-epics-and-stories` | 检查故事是否覆盖正常流程、失败分支与边界，补充分工和验收口径 | 将需求与架构拆分为可独立实施、可验收的故事 | `_bmad-output/planning-artifacts/epics+stories.md` |
| 规则整理：`bmad-project-context` | 汇总不能随意推断的项目约定，如禁报公式、账本来源、时间基准和幂等键 | 整理供后续实现参考的上下文，检查规则与代码的对应关系 | 根目录 `project-context.md` |
| 迭代组织：`bmad-sprint-planning` | 根据依赖关系检查任务准备情况，并在实施中更新故事状态 | 整理迭代跟踪信息，区分未开始、开发中、待评审和完成状态 | `_bmad-output/implementation-artifacts/sprint-status.yaml` |
| 实施与联调：`bmad-build` | 提供 PRD、架构、项目上下文和目标故事；针对实现反馈修正范围与行为 | 澄清任务、制定实施步骤、编写 API 与两端代码，并补充测试和实施记录 | `apps/`、`tests/`；implementation-artifacts 中的身份模块规格与上下文 |
| 代码检查：`bmad-code-review` | 对照验收条件检查越权、名额超卖、重复入账、核销与过期竞争等风险 | 检查实现是否符合规则，提出问题并协助修复，关联相应测试入口 | 修订后的代码与测试；根目录 `decision-log.md` 汇总决策与实现对应关系 |

### 从规则讨论到实现验证

交互的重点是将业务约束落实为可核查的实现。例如，余额方案对照 AD-1、FR-22 与 NFR-3，确定由流水汇总得到余额，代码对应 `apps/api/src/ledger.mjs`；报名方案对照 AD-5 与 FR-12，使用数据库条件更新控制最后名额，代码对应 `registrations.mjs`；兑换方案对照 AD-3 与 FR-25、FR-26，将扣分、库存、订单及过期返还纳入事务，代码对应 `gifts.mjs`。

每轮讨论后按“需求或规则 → 代码改动 → 验收入口”检查是否闭合。具体取舍见 [decision-log.md](decision-log.md)，项目度量与规划深度对照分析见 [retrospective.md](retrospective.md)。交付复盘以现有产物为依据，不将测试入口等同于测试通过记录。

## 技术栈

- Node.js 24（原生 ESM，无转译器）+ NestJS 12 + Express 5
- Prisma 8 preview 的 MySQL 驱动（`@prisma/orm-mysql`），全部业务写入走参数化 raw SQL + 事务
- MySQL 8（`DATETIME(3)`、原生 `JSON`、CHECK、唯一约束）
- 后台：Vue 3 + Vite 7 + Element Plus
- 学生端：微信原生小程序（`apps/miniprogram`，无需构建）

## 最终项目文件结构

以下结构以 GitHub `main` 分支提交 `6daf74b` 为核对基准，展示主要源码、BMAD 产物、对照实验及录屏文件；同类页面和框架内部文件按目录归并。依赖目录、Git 内部文件、本机日志和私有配置不在结构树中展开。

```text
project/
├── README.md                         # 项目说明、协作过程、结构与启动步骤
├── decision-log.md                   # 15 条决策、依据与实现验证
├── retrospective.md                  # 项目度量、实验 A 与收益测算
├── project-context.md                # 技术约定与关键实现规则
├── package.json                      # 工作区及构建、测试、迁移命令
├── package-lock.json                 # 锁定依赖版本
├── .env.example                      # 环境配置模板
├── .gitignore
├── .dockerignore
├── compose.yaml                      # MySQL、API、后台容器编排
├── 开始.cmd                          # 本机操作入口
├── 发布者和超级管理员.mp4             # 后台角色操作录屏
├── 小程序端-学生核销员.mp4            # 学生与核销员操作录屏
├── 对照1.5.mp4                       # 对照实验录屏
├── examples/
│   └── qinghe-standalone/            # 对照实验项目
│       ├── README.md
│       ├── package.json
│       ├── project.config.json
│       ├── docs/                    # 演示脚本与界面预览
│       ├── miniprogram/
│       │   ├── pages/               # 活动、发布、名单、商城、核销等页面
│       │   ├── custom-tab-bar/
│       │   ├── utils/
│       │   ├── config.js
│       │   ├── app.js
│       │   ├── app.json
│       │   ├── app.wxss
│       │   └── sitemap.json
│       ├── server/                  # database.js、export.js、index.js、service.js
│       ├── scripts/                 # 检查、编译、预览、数据库导出及服务管理
│       ├── tests/                   # 配置、HTTP、页面与业务测试
│       ├── start.bat
│       ├── start-lan.bat
│       ├── start-service.bat
│       └── stop-service.bat
├── .agents/
│   └── skills/                       # 项目安装的 BMAD 智能体与工作流定义
├── _bmad/                            # BMAD 配置、清单及辅助脚本
│   ├── _config/
│   ├── bmm/
│   ├── core/
│   ├── custom/
│   └── scripts/
├── _bmad-output/
│   ├── planning-artifacts/
│   │   ├── product-brief.md
│   │   ├── PRD.md
│   │   ├── review-prd-quality.md
│   │   ├── architecture.md
│   │   └── epics+stories.md
│   └── implementation-artifacts/
│       ├── sprint-status.yaml
│       ├── epic-1-context.md
│       └── spec-epic-1-identity-access.md
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── main.mjs              # 服务启动
│   │   │   ├── app.mjs               # 应用与接口组织
│   │   │   ├── identity.mjs          # 身份与账号
│   │   │   ├── security.mjs          # 密码、会话与授权
│   │   │   ├── wechat.mjs            # 微信身份适配
│   │   │   ├── roster.mjs            # 名单导入
│   │   │   ├── activities.mjs        # 活动、审核及动态码
│   │   │   ├── registrations.mjs     # 报名与名额
│   │   │   ├── attendance.mjs        # 签到签退与入账
│   │   │   ├── ledger.mjs            # 双账户流水查询
│   │   │   ├── gifts.mjs             # 兑换、核销与过期返还
│   │   │   ├── bans.mjs              # 禁报规则
│   │   │   ├── scheduling.mjs        # 定时结算
│   │   │   ├── uploads.mjs           # 图片上传
│   │   │   ├── store.mjs             # 数据库访问与事务
│   │   │   └── domain.mjs            # 共享领域工具
│   │   ├── prisma/
│   │   │   ├── migrations/          # 001_identity.sql、002_activities.sql
│   │   │   ├── migrate.mjs
│   │   │   ├── seed.mjs
│   │   │   └── contract.prisma       # 同目录含生成的 JSON 与类型文件
│   │   ├── prisma.config.ts
│   │   ├── package.json
│   │   └── Dockerfile
│   ├── admin/
│   │   ├── src/                     # App.vue、main.js、api.js
│   │   ├── index.html
│   │   ├── vite.config.js
│   │   ├── nginx.conf
│   │   ├── package.json
│   │   └── Dockerfile
│   └── miniprogram/
│       ├── pages/
│       │   ├── login/               # 登录
│       │   ├── catalog/             # 活动列表
│       │   ├── activity/            # 活动详情、报名与扫码
│       │   ├── registrations/       # 我的报名
│       │   ├── gifts/               # 文创商城
│       │   ├── orders/              # 兑换订单
│       │   ├── redeem/              # 核销
│       │   ├── ledger/              # 积分与时长明细
│       │   └── mine/                # 个人中心
│       ├── utils/                   # API、扫码、格式化与兑换码工具
│       ├── styles/
│       ├── vendor/                  # 二维码组件
│       ├── app.js
│       ├── app.json
│       ├── app.wxss
│       ├── project.config.json
│       └── package.json
├── tests/
│   ├── clients.test.mjs             # 客户端单元测试
│   ├── security.test.mjs            # 安全与授权单元测试
│   ├── mysql.integration.mjs        # 身份及数据库集成测试
│   ├── e2e.mjs                      # HTTP 全流程验收
│   ├── domain.mjs                   # 时长、禁报及过期领域验收
│   └── check-api.mjs                # API 代码检查
├── scripts/                         # 菜单、状态检查与 seed-demo.mjs
└── samples/
    └── images/                      # 演示凭证与礼品图片
```

对照实验说明位于 `examples/qinghe-standalone/README.md`。三份录屏均位于仓库根目录，分别对应后台操作、小程序操作和对照实验。运行时生成的 `uploads/` 不纳入 Git，因此未列入上述仓库结构。

## 启动（本机）

前置：Node 24.11+、MySQL 8；创建 DATABASE_URL 指向的数据库并授予应用账号访问权限。`.env` 需包含 `DATABASE_URL`、`ADMIN_IDENTIFIER`、`ADMIN_INITIAL_PASSWORD`、`INITIAL_ACCOUNT_PASSWORD`、`CHECKIN_SECRET`、`ADMIN_ORIGIN`、`PORT`。

```sh
cp .env.example .env
# 编辑 .env：填写数据库连接及密码，设置 CHECKIN_SECRET
# 本地后台使用 ADMIN_ORIGIN=http://localhost:5173
npm ci
npm run db:migrate      # 001 身份 + 002 活动/报名/签到/礼品，幂等
npm run db:seed         # 初始化管理员（已存在则不改密码）
npm run demo:seed       # 可选：演示账号、活动、礼品、当场可签到/签退的演示活动
npm start --workspace apps/api       # API :3000
npm run dev --workspace apps/admin   # 后台 :5173（/api 代理到 3000）
```

- 后台：<http://127.0.0.1:5173>
- API 健康检查：<http://127.0.0.1:3000/health>
- 小程序：微信开发者工具导入 `apps/miniprogram`，在 `utils/api.js` 的 `DEFAULT_BASE` 配置可访问的 API。模拟器可用 `http://127.0.0.1:3000`。真机发布版需配置设备可访问的 HTTPS API 域名，并在微信后台配置合法域名。
- 图片上传：后台发布活动凭证、维护礼品图片时直接选图，文件保存到仓库 `uploads/`（已 gitignore），通过 `/uploads/<文件名>` 访问；后台 Vite 已代理 `/uploads`，小程序用 `api.assetUrl()` 拼接当前服务器地址。

生产用 Docker Compose：`docker compose up --build` 会自动迁移、初始化管理员并启动 API 与后台（后台 8080）。本次验证环境未安装 Docker，Compose 未实跑。

## 演示账号

| 角色 | 账号 | 密码 | 入口 |
|---|---|---|---|
| 管理员 | `admin` | 以 `.env` 中的 `ADMIN_INITIAL_PASSWORD` 为准 | 后台 |
| 发布者 | `pub1` | `123456` | 后台「发布活动 / 我的活动」 |
| 核销员 | `red1` | `123456` | 后台「核销」或小程序核销页 |
| 学生 | `S2026001` | `123456` | 小程序（也支持微信一键登录） |

`npm run demo:seed` 会幂等补齐上述账号、4 场常规活动、1 场待审核活动、3 种带图片的礼品，并刷新「即时签到演示 / 现场签退演示」两场活动的相对时间与 S2026001 的报名状态，便于现场演示扫码签到入账与扫码签退计时。演示图片位于 `samples/images/`，脚本会复制到 `uploads/` 并写入凭证/礼品图片字段。

### 小程序导航

| 页面 | 内容 |
|---|---|
| 活动（首页） | 面向本人学院年级的可报名活动，支持筛选、排序、下拉刷新，前台每 15 秒更新 |
| 商城 | 文创礼品图片卡片、积分余额、兑换与订单入口 |
| 我的 | 个人信息、可用积分/志愿时长、积分明细/订单/商城快捷入口、我的报名与签到签退入口 |

签到与签退都在活动详情页完成：点击「扫码签到 / 扫码签退」扫描现场投屏的动态二维码；扫码不可用时保留 6 位动态码手动输入作为兜底。二维码内容为 `CAMPUS|CHECKIN|活动ID|6位码`（签退为 `CHECKOUT`），10 秒轮换，截图或转发旧码会失效。

兑换成功后，小程序会打开订单并出示兑换二维码。学生也可以在「我的订单」再次出示，核销员用小程序扫码，网页核销台可手动输入 12 位码。

## 功能与规则

| 能力 | 实现要点 |
|---|---|
| 发布活动 | 标题/类型/学院/年级/名额(1–20)/起止时间/地点/签到方式/凭证图片；结束早于开始、时长≤10 分钟、5 分活动说明<20 字、漏凭证均拒绝；志愿时长固定签到+签退且无分值；提交后类型与分值锁定；学院/年级候选项来自学生名单 |
| 审核 | 管理员看到凭证图片预览与分值说明；通过→已发布并记录审核人/时间/快照；驳回必须原因，发布者修改后回到待审核，历史审核保留 |
| 学生浏览 | 小程序活动页仅显示已发布、本人学院年级、未开始的活动；可按类型筛选、按时间排序、下拉刷新；待审核活动对学生不可见，管理员可审核，发布者可查看本人活动 |
| 报名 | 校验禁报、非发布、已开始、学院年级、重复报名、时间冲突、条件更新名额防超卖；取消在开始前可操作并释放名额；重新报名复用原记录 |
| 动态二维码 | 活动维度 HMAC 6 位码，每 10 秒换一次；后台「投屏签到码/签退码」渲染成二维码并显示倒计时；当前周期有效，上一周期返回「已失效」；同一周期多人共用 |
| 签到/签退 | 学生扫描现场动态二维码；开始前后 5 分钟内签到；志愿活动结束前后 5 分钟内扫描签退码，按实际签到/签退差值四舍五入到分钟；未签到直接签退、签退早于签到、扫错类型的码均拒绝 |
| 账本 | 唯一余额来源 `ledger_entry`：积分与分钟分单位聚合；完成即入账，`(studentId,unit,kind,sourceId)` 唯一保证重复触发不重复入账；明细分页 20 条 |
| 缺席/禁报 | 定时任务每 30 秒扫描「已报名未签到且开始 5 分钟后」；写 `no_show`，不改变报名状态；计数达到 3 次后，候选解除时间 = 本次触发时刻 + `[7 + 3×(计数−3)]` 天，并与现有解除时间取较晚者；到期自动清零；取消/活动取消不计旷 |
| 礼品 | 管理员新增/编辑库存/图片/上下架，库存、图片与上下架变更必须填原因并写审计；学生兑换按 `(studentId,giftId,requestId)` 幂等，扣分、减库存、生成兑换码同事务；库存/余额不足拒绝 |
| 核销 | 12 位兑换码一次性核销，记录核销员与时间；重复核销返回首次核销时间；已过期/不存在拒绝；核销员只有核销入口 |
| 审计 | 操作人/目标账号均关联姓名与账号，界面显示中文动作名、原因与变更前后字段，可按活动/报名签到/礼品核销/账号安全筛选 |
| 过期返还 | 订单 7 天未核销：置为已过期 + 返还积分流水 + 库存 +1，同事务且幂等（`expireOrders` 定时执行） |

时间统一以 UTC 存储、接口返回 ISO，业务窗口按绝对时间判定。界面以上海时间为使用口径；小程序当前使用设备本地时区格式化，设备需设置为 `Asia/Shanghai`。

## 主要接口

| 方法与路径 | 说明 |
|---|---|
| POST `/auth/admin/login`、`/auth/student/login`、`/auth/wechat/login` | 管理员、账号密码（发布者/核销员/学生）、微信 |
| GET `/me`、POST `/auth/password`、`/auth/logout` | 会话与改密 |
| GET `/activities`、`/activities/:id`、`/activities/mine` | 学生列表/详情、发布者列表 |
| POST `/activities`、PATCH `/activities/:id`、POST `/activities/:id/cancel` | 发布与修改、取消 |
| POST/DELETE `/activities/:id/registrations` | 报名/取消 |
| GET `/activities/:id/checkin-code`、`/checkout-code` | 发布者/管理员取当前 10 秒签到码 / 签退码 |
| POST `/activities/:id/checkin`、`/checkout` | 学生扫码签到、扫码签退（body 带 6 位动态码） |
| POST `/uploads` | 发布者/管理员上传 PNG/JPEG/WebP/GIF 凭证或礼品图片（≤4MB），返回 `/uploads/...` |
| GET `/activities/targets` | 发布者/管理员读取学生名单中的学院与年级候选项 |
| GET `/students/me/home`、`/registrations`、`/ledger?page=`、`/orders` | 学生首页、我的活动、账本、订单 |
| GET `/gifts`、POST `/gifts/:id/redeem` | 商城与兑换 |
| POST `/redeemer/redeem` | 核销码 |
| GET/POST `/admin/activities`、`/admin/activities/:id/review` | 审核队列与结论 |
| GET/POST `/admin/gifts`、PATCH `/admin/gifts/:id` | 礼品维护（原因必填） |
| GET/POST `/admin/accounts`、PATCH `/admin/accounts/:id`、POST `/admin/roster/import`、GET `/admin/audits` | 账号、名单、审计 |

## 验证

以下数据库测试均使用独立测试库；HTTP 和领域脚本会清空目标库，不能指向业务数据库。HTTP 测试需另开终端，将测试 API 的 DATABASE_URL 指向同一测试库，并用 PORT=3100 启动 API。

```powershell
# 1) HTTP 全流程
$env:DATABASE_URL='mysql://user:pass@127.0.0.1:3306/campus_e2e?allowPublicKeyRetrieval=true'
$env:E2E_BASE='http://127.0.0.1:3100'
node tests/e2e.mjs

# 2) 领域验收（时长、缺席、禁报公式、过期返还）
node tests/domain.mjs     # 沿用上述独立测试库的 DATABASE_URL

# 3) 客户端与安全单元测试，不依赖真实 MySQL
npm test
```

HTTP 与领域测试连接真实 MySQL；npm test 执行客户端与安全单元测试。已有验收记录包含 HTTP 全流程 61 项断言、领域验收 18 项断言；身份阶段另有单元测试 7/7、MySQL 集成测试 9/9 的记录。历史数量不作为当前版本测试总数，当前结果以各命令输出为准。覆盖场景包括发布审核、学生可见性、报名并发、动态码和窗口边界、时长结算、入账幂等、禁报、兑换核销及过期返还。

