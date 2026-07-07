# 自媒体运营管理平台

这是一个基于 React + TypeScript + Vite 构建的自媒体运营管理平台原型，用于管理账号矩阵、选题策划、内容生产、素材资料、发布排期、数据分析和复盘知识库。

当前项目支持两种运行方式：

- 前端 mock 模式：业务数据保存在浏览器 LocalStorage 中，首次访问自动初始化演示数据。
- 后端 API 样板模式：`backend` 目录提供 Express + TypeScript + Prisma 后端，已具备账号、选题、内容、素材、指标、复盘、OAuth 样板、同步任务和发布任务接口。

## 当前定位

当前版本是“本地前端 SaaS 原型 + 后端样板架构”：

- 前端默认仍使用 LocalStorage mock 数据。
- 后端已提供 API 结构，但真实平台授权、真实发布、真实同步仍需要正式平台 API 接入。
- 账号授权、热点发现当前是 mock 或样板流程；内容发布当前是“多平台发布预览 + 辅助发布”，不会自动发到平台。
- 平台密钥、ClientSecret、AccessToken、RefreshToken 不进入前端。
- 支持演示账号登录，也支持注册本地账号。
- 每个登录用户拥有独立的本地业务数据。

如果后续需要真实管理平台账号、真实发布内容、真实同步数据，需要在后端接入各平台官方开放平台，完成 OAuth 授权、Token 加密托管、接口调用、任务队列和审计日志。

## 技术栈

- React 18
- TypeScript
- Vite
- React Router
- Recharts
- Lucide React
- LocalStorage 本地持久化
- Express 后端样板
- Prisma ORM
- SQLite 开发数据库，PostgreSQL 生产预留

## 前端启动

### 安装依赖

```bash
npm install
```

### 启动开发服务

```bash
npm run dev
```

默认访问：

```text
http://localhost:5173/contents
```

### 构建项目

```bash
npm run build
```

构建命令会先执行 TypeScript 类型检查，再执行 Vite 构建。

## 后端启动

后端代码位于：

```text
backend/
```

安装依赖：

```powershell
cd backend
npm install
```

复制环境变量：

```powershell
Copy-Item .env.example .env
```

开发环境至少需要配置：

```text
DATABASE_URL="file:./dev.db"
JWT_SECRET="本地随机字符串"
TOKEN_ENCRYPTION_KEY="本地随机字符串"
FRONTEND_URL="http://localhost:5173"
API_BASE_URL="http://localhost:3000"
PORT="3000"
NODE_ENV="development"
```

生成 Prisma Client 并初始化数据库：

```powershell
npm run prisma:generate
npm run db:push
npm run seed
```

启动后端：

```powershell
npm run dev
```

健康检查：

```text
http://localhost:3000/health
```

后端类型检查和构建：

```powershell
npm run typecheck
npm run build
```

## Mock 模式与 API 模式

前端环境变量位于根目录 `.env`，可以从 `.env.example` 复制：

```powershell
Copy-Item .env.example .env
```

mock 模式：

```text
VITE_USE_MOCK=true
VITE_API_BASE_URL=http://localhost:3000/api
VITE_BACKEND_SAMPLE_USER_ID=dev-user
```

说明：

- 页面主体数据继续来自 LocalStorage。
- 首次访问会自动写入演示数据。
- 同步任务、OAuth 样板、发布任务如果配置了 `VITE_API_BASE_URL`，会优先访问后端；后端不可用时保留本地兜底。

API 模式预留：

```text
VITE_USE_MOCK=false
VITE_API_BASE_URL=http://localhost:3000/api
```

说明：

- 当前页面仍尽量保持 `AppDataContext` 对外 API 不变。
- 真实全量 API 数据源尚未完全替换 LocalStorage。
- 后续接真实后端时，应让页面只依赖 service/context，不直接访问 LocalStorage。

## 数据库迁移

开发环境默认 SQLite：

```text
backend/dev.db
```

常用命令：

```powershell
cd backend
npm run db:push
npm run seed
```

如果使用迁移文件：

```powershell
npm run prisma:migrate
```

如果切换 PostgreSQL：

1. 将 `backend/prisma/schema.prisma` 的 datasource provider 从 `sqlite` 改为 `postgresql`。
2. 将 `backend/.env` 中的 `DATABASE_URL` 改为 PostgreSQL 连接串。
3. 重新执行 Prisma migration。
4. 生产环境建议把 JSON 字符串字段升级为 `jsonb`，状态字段升级为 enum 或严格应用层枚举。

## OAuth 配置

当前 OAuth 是样板流程：

- `POST /api/oauth/:platform/authorize-url`
- `GET /oauth/:platform/mock-consent`
- `GET /oauth/:platform/callback`
- `POST /api/accounts/:id/refresh-token`
- `POST /api/accounts/:id/revoke-authorization`

安全边界：

- ClientSecret 不进入前端。
- AccessToken 和 RefreshToken 不返回前端。
- Token 通过后端 `TokenVault` 加密存储。
- OAuth `state` 用于防 CSRF。
- 删除授权时清理本地 Token 密文。

真实平台接入时，需要在后端新增或替换 PlatformAdapter，并为每个平台配置：

- ClientId
- ClientSecret
- Callback URL
- Scopes
- Token 刷新策略
- 授权撤销策略

## 发布任务架构

后端发布任务 API：

```text
GET /api/publish/jobs
POST /api/publish/jobs
GET /api/publish/jobs/:jobId
POST /api/publish/jobs/:jobId/execute
POST /api/publish/jobs/:jobId/cancel
POST /api/publish/jobs/:jobId/retry
POST /api/publish/jobs/:jobId/manual-complete
```

当前规则：

- 当前前端默认五个平台都是 `assistedOnly`：抖音、B站、小红书、视频号、微信公众号。
- 未接入官方 API 的平台只展示平台预览和辅助发布步骤。
- 辅助发布支持复制标题、正文、话题/标签，打开官方后台，手动标记已发布，粘贴作品链接，进入数据记录和复盘。
- 所有发布动作写入 `OperationLog`。
- 不伪装成已经接入微信、抖音、小红书、B 站等真实发布 API。

详细说明见：

```text
docs/platform-preview-adaptation.md
```

## 敏感信息与 Git

根目录和后端目录都通过 `.gitignore` 排除：

- `.env`
- `.env.*`
- `*.db`
- `*.log`
- `node_modules`
- `dist`

保留 `.env.example` 用于说明变量名。真实密钥、数据库连接串、平台 ClientSecret、Token 不应进入 Git。

## Windows 桌面快捷方式

项目根目录包含两个 PowerShell 脚本：

- `start-dev.ps1`：启动 Vite 开发服务，并自动打开浏览器，默认进入内容生产页。
- `create-shortcut.ps1`：在桌面创建 `内容闭环运营工作台.lnk` 快捷方式，可通过 `-HomePath` 指定打开页面。

在项目根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1
```

如需创建直接打开“设置 -> 页面显示”的快捷方式：

```powershell
powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1 -HomePath "/settings?tab=display"
```

如果需要开机自动启动：

```powershell
powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1 -AddToStartup
```

也可以使用绝对路径执行：

```powershell
powershell -ExecutionPolicy Bypass -File "D:\project\myfirstpj\create-shortcut.ps1"
```

双击快捷方式后会启动本地开发服务并打开配置的 `HomePath`，默认是 `/contents`，便于直接进入发布预览。请不要关闭标题为 `Media Ops Dev Server` 的 PowerShell 窗口，否则网页服务会停止。

后续涉及入口路径、设置页、核心页面默认视图或页面显示偏好的改动，都需要同步更新 README 与快捷打开方式说明。

## 登录说明

项目使用本地演示登录方案：

- 进入 `/login` 后可以点击演示登录。
- 也可以注册本地账号。
- 用户信息和登录状态保存在 LocalStorage。
- 演示登录不是生产级认证，仅用于本地原型体验。

相关 LocalStorage Key：

- `media-ops-workbench-users-v1`
- `media-ops-workbench-session-v1`

## 页面显示偏好

入口：`/settings?tab=display`

设置页的“页面显示”统一管理普通用户可理解的显示偏好：

- 筛选导航样式：控制账号矩阵、选题策划、内容生产、发布日历、素材资料库、数据分析、复盘知识库的筛选区使用“下拉筛选”还是“标签筛选”。
- 内容展示方式：按页面单独设置，例如账号矩阵的卡片/列表、选题策划的卡片/看板、内容生产的卡片/列表、素材资料库的卡片/列表、复盘知识库的卡片/列表。
- 信息密度：支持舒适、标准、紧凑三档，用于调整页面间距和内容密度。

该偏好仅影响页面呈现，不改变账号分组、内容状态、素材分类等业务数据。

## 功能模块

### 工作台 `/dashboard`

工作台用于快速查看当天运营状态和关键提醒，保留核心流程概览。

主要能力：

- 今日发布
- 今日创作
- 今日复盘
- 逾期补做
- 内容流程概览
- 总账号数
- 本周发布数
- 本周播放/阅读
- 本周涨粉
- 待发布内容
- 待复盘内容
- 账号表现排行
- 内容表现排行
- 近 7 日数据趋势
- 长时间未更新内容提醒

### 账号矩阵 `/accounts`

账号矩阵是平台的核心业务模块，用于管理不同平台、不同定位的运营账号。

主要能力：

- 新增、编辑、删除账号
- 批量选择账号
- 批量删除账号
- 平台筛选
- 分组筛选
- 状态筛选
- 关键词搜索
- 账号分组管理
- 批量加入分组
- 粘贴 CSV 或表格文本批量导入账号
- 导出当前账号列表为 CSV
- 授权状态展示
- 重新授权与取消授权入口
- 辅助发布可用状态提示
- 展示粉丝数、本周涨粉、本月发布数、总播放/阅读、账号定位

新增账号只填写账号昵称、账号定位、所属分组、备注等运营管理信息，不填写平台账号密码。授权入口放在账号矩阵中，点击“抖音授权”等按钮后，未来会跳转到对应平台的官方授权页面；当前官方授权暂未开放的平台仍可使用发布预览、复制文案、打开创作者后台、手动记录发布结果和进入复盘。

### 账号详情 `/accounts/:accountId`

账号详情页用于查看单个账号的运营表现和关联内容。

主要能力：

- 账号基础信息
- 数据概览
- 关联内容列表
- 内容表现摘要
- 返回账号矩阵时保留列表筛选、分页、滚动位置和高亮状态

### 选题策划 `/topics`

选题策划用于管理内容创意和热点机会，不再把选题和内容作品混在同一个对象中。

主要能力：

- 选题卡片视图
- 选题看板视图
- 新增、编辑、删除选题
- 目标人群
- 用户痛点
- 内容角度
- 预期互动点
- 适合平台
- 参考链接
- 选题评分
- 从选题生成内容
- 模拟热点发现
- 从热点生成选题
- 收藏热点
- 查看热点来源
- 将热点加入素材资料库

热点数据当前来自演示数据和 LocalStorage，不是真实抓取。

### 内容生产 `/contents`

内容生产模块只负责具体内容作品的生产管理和发布操作，不再混入素材收集箱职责。

主要能力：

- 内容列表
- 内容详情
- 按状态筛选
- 按平台筛选
- 按账号筛选
- 按内容类型筛选
- 内容生产流程管理
- 文案、脚本、封面文案管理
- 内容任务管理
- 从内容发起多平台发布预览
- 创建辅助发布记录和定时发布提醒
- 查看发布记录
- 重新发布失败项
- 取消未执行的定时发布

### 内容详情 `/contents/:contentId`

内容详情页用于查看和编辑单个内容作品。

主要能力：

- 内容基础信息
- 文案脚本
- 生产任务
- 关联素材
- 排期信息
- 发布记录
- 数据表现
- 复盘入口

发布记录会展示每次辅助发布的账号、平台、发布时间、人工发布状态和作品链接。

### 发布日历 `/calendar`

发布日历用于集中查看和调整内容排期。

主要能力：

- 月历视图
- 拖拽排期
- 点击日期编辑当天安排
- 当天多项计划内部滚动预览
- 按平台筛选
- 按账号筛选
- 按内容状态筛选
- 按计划类型筛选
- 显示内容标题、平台、账号、状态、发布时间
- 定时发布任务特殊标记
- 区分普通排期、定时发布、待生产、待复盘、已发布

定时发布不会在后台真实执行。当前仅在前端打开时提示是否模拟执行已到期任务。

### 素材资料库 `/materials`

素材资料库用于管理独立素材资产。

主要能力：

- 新增、编辑、删除素材
- 按素材类型筛选
- 标签管理
- 来源链接
- 关联选题
- 关联内容
- 不同类型素材使用不同标签颜色
- 保存外部案例信息到本地
- 编辑弹窗存在未保存修改时，关闭前二次确认

当前不做真实文件上传，也不做真实网页爬虫。所谓“保存外部案例”是将用户输入或粘贴的案例信息保存为本地素材记录，避免只依赖外部链接。

### 数据分析 `/analytics`

数据分析中心用于查看内容、账号和平台的数据表现。

主要能力：

- 时间范围筛选
- 平台筛选
- 账号筛选
- 内容类型筛选
- 总播放/阅读
- 总点赞
- 总评论
- 总收藏
- 总转发
- 总涨粉
- 总转化
- 平均互动率
- 播放/阅读、互动、涨粉趋势
- 平台对比
- 账号对比
- 内容类型对比
- 内容排行榜
- 爆款分析
- 粉丝画像分析
- 从爆款内容生成复盘记录

粉丝画像当前使用演示数据模拟，包括性别分布、年龄分布、地域分布、活跃时间段和兴趣标签。

### 复盘知识库 `/reviews`

复盘知识库用于沉淀内容运营经验。

主要能力：

- 爆款案例
- 失败案例
- 可复用经验
- SOP 沉淀
- 从内容复盘生成知识库记录
- 新增、编辑、删除复盘记录

### 设置 `/settings`

设置页面向普通用户，只管理个人信息、页面显示、数据备份和系统信息。

主要能力：

- 个人信息：昵称、头像上传、登录状态和账号安全说明。
- 页面显示：主题、主色、筛选区样式、主内容展示方式、信息密度。
- 数据与备份：数据概况、导出备份、导入备份、恢复演示数据、清空当前用户数据。
- 账号与安全：当前登录用户、登录方式、退出登录、本地数据隔离说明。
- 关于系统：版本、产品名称、运行模式和功能概览。

普通用户不需要，也不应该在设置页填写任何平台密钥、平台账号密码或授权调试信息。平台账号管理入口在 `/accounts`。

`/import-export` 当前会重定向到 `/settings?tab=data`。

## 路由结构

```text
/login
/register
/dashboard
/accounts
/accounts/:accountId
/topics
/contents
/contents/:contentId
/calendar
/materials
/analytics
/reviews
/settings
```

兼容路由：

```text
/pipeline -> /dashboard#content-flow
/import-export -> /settings?tab=data
```

## 数据模型概览

核心模型定义在 `src/types.ts`。

主要模型：

- `Platform`：平台信息。
- `Account`：平台账号，是业务核心对象。
- `AccountGroup`：账号分组。
- `Topic`：选题，不等同于具体内容作品。
- `Content`：具体内容作品，可关联 `topicId`。
- `Task`：内容生产任务。
- `Material`：素材资产，可关联选题和内容。
- `Metric`：数据记录，支持平台、账号、内容维度分析。
- `Review`：复盘知识库记录。
- `PublishJob`：发布任务，支持立即发布和定时发布。
- `AudienceInsight`：粉丝画像模拟数据。
- `HotTopic`：热点发现模拟数据。

## 数据持久化

数据层主要位于：

```text
src/data/demoData.ts
src/data/storage.ts
src/context/AppDataContext.tsx
```

LocalStorage Key：

```text
media-ops-workbench-data-v2:{userId}
```

页面显示偏好 Key：

```text
media-ops-user-preference-v1
```

历史兼容 Key：

```text
media-ops-workbench-data-v1
```

首次访问时，如果当前用户没有业务数据，会自动写入新的演示数据。读取旧数据时会通过兼容逻辑补齐缺失字段，避免页面崩溃。

## 本地模拟能力边界

### 账号授权

相关服务：

```text
src/services/accountAuthService.ts
```

当前实现：

- 前端只保存账号运营资料和授权状态。
- 账号矩阵保留官方授权入口。
- 官方授权暂未开放时显示辅助发布可用。
- 辅助发布支持发布预览、复制文案、打开创作者后台、手动记录发布结果。

未实现：

- 真实官方授权跳转。
- 真实平台自动发布。
- 服务端授权凭据托管。
- 真实账号数据同步。

### 内容发布

相关服务：

```text
src/services/publishService.ts
```

当前实现：

- 多平台发布配置模型。
- 抖音、B站、小红书、视频号、微信公众号独立预览。
- 平台动态发布表单。
- 发布前字段和素材检查。
- 复制发布材料、打开官方后台、手动标记已发布、填写作品链接、进入复盘。

未实现：

- 真实内容发布。
- 真实多平台 API 推送。
- 真实后台定时任务。
- 真实失败重试队列。

### 热点发现

相关服务：

```text
src/services/hotTopicsService.ts
```

当前实现：

- 使用 demoData 和 LocalStorage 提供模拟热点数据。
- 支持筛选、排序、收藏、生成选题、加入资料库。

未实现：

- 真实抓取百度、微博、小红书、抖音、B 站热点。
- 真实定时更新。
- 真实反爬、代理、数据清洗和去重。

## 目录结构

```text
src/
  auth/                 本地认证存储
  components/           业务组件和通用组件
    accounts/           账号矩阵组件
    analytics/          数据分析组件
    contents/           内容生产组件
    layout/             页面布局组件
    materials/          素材组件
    publish/            发布组件
    reviews/            复盘组件
    topics/             选题组件
  context/              全局数据上下文
  data/                 演示数据和 LocalStorage 数据层
  pages/                页面级组件
  services/             可替换的业务服务层
  utils/                工具函数
  App.tsx               路由配置
  main.tsx              应用入口
  types.ts              核心类型定义
```

## 常见问题

### 打不开网页预览

先确认开发服务是否正在运行：

```powershell
npm run dev
```

如果使用桌面快捷方式，请确认标题为 `Media Ops Dev Server` 的 PowerShell 窗口没有被关闭。

推荐访问：

```text
http://127.0.0.1:5173/dashboard
```

如果端口被占用，可以关闭旧的 Vite 进程后重新启动。

### 桌面快捷方式提示找不到脚本

请在项目根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1
```

如果当前目录不是项目根目录，请使用绝对路径：

```powershell
powershell -ExecutionPolicy Bypass -File "D:\project\myfirstpj\create-shortcut.ps1"
```

### 页面没有演示数据

通常是当前用户的 LocalStorage 数据为空或旧数据异常。可以进入设置页恢复演示数据，也可以清理浏览器 LocalStorage 后重新访问。

业务数据 Key 格式：

```text
media-ops-workbench-data-v2:{userId}
```

### 构建出现 esbuild spawn EPERM

如果在受限环境中运行构建，可能出现 `esbuild spawn EPERM`。这通常是环境权限限制，不一定是代码问题。可以在普通本地 PowerShell 中重新运行：

```powershell
npm run build
```

## 后端化升级建议

如果要从本地原型升级为真实生产系统，建议按阶段推进。

### 第一阶段：真实用户和数据后端

- 新增后端服务。
- 新增数据库。
- 接入真实用户注册、登录和权限。
- 将 LocalStorage 数据迁移为后端数据表。
- 保留 LocalStorage 作为草稿缓存或离线缓存。

### 第二阶段：账号授权中心

- 接入各平台官方开放平台。
- 使用 OAuth 或官方授权流程。
- Token 和 RefreshToken 只保存在后端。
- 前端只展示授权状态和有效期。
- 加入授权失效提醒和重新授权流程。

### 第三阶段：真实发布中心

- 后端实现发布任务队列。
- 后端执行定时发布。
- 支持失败重试、限流、审计日志。
- 不同平台发布适配器独立封装。
- 前端展示发布进度和结果。

### 第四阶段：真实数据分析

- 后端定时同步平台数据。
- 建立指标聚合表。
- 支持账号、平台、内容、时间维度查询。
- 支持爆款规则配置和自动复盘建议。

### 第五阶段：热点和素材自动化

- 后端实现热点采集服务。
- 接入合法的数据源或平台开放接口。
- 增加去重、分类、标签提取和趋势判断。
- 素材库支持真实文件上传、网页快照、OCR 和全文检索。

## 开发注意事项

- 不要把业务逻辑全部写进页面组件，优先放入 `services`、`data`、`context` 或专门的业务组件。
- 不要在前端硬编码真实 API Key、账号密码或敏感配置。
- 当前平台登录、发布、热点都是模拟能力，页面文案应明确提示用户。
- TypeScript 不应使用 `any`，优先定义准确类型。
- 删除、批量删除、关闭未保存表单等高风险操作需要二次确认。
- 表单输入、CSV 导入、外部链接等用户输入需要做基本校验。
- 保持左侧导航结构稳定，页面内部可以继续优化信息层级和视觉表现。
