# 后端脚手架说明

这是自媒体运营管理平台的后端样板服务。当前已经实现基础 CRUD、OAuth 样板授权、TokenVault 加密托管、Mock 数据同步任务、Mock/辅助发布任务和操作日志。

注意：当前不包含真实平台授权、真实发布或真实数据同步。所有未接入真实 API 的能力必须继续明确显示为 mock 或待接入。

## 技术栈

- Node.js
- Express
- TypeScript
- Prisma
- SQLite 开发数据库
- PostgreSQL 生产数据库预留

## 目录结构

```text
backend/
  prisma/
    schema.prisma
  src/
    config/
    modules/
      auth/
      accounts/
      platforms/
      oauth/
      publish/
      sync/
      analytics/
      logs/
    shared/
    app.ts
    main.ts
```

## 启动步骤

先进入后端目录：

```powershell
cd backend
```

安装依赖：

```powershell
npm install
```

复制环境变量示例：

```powershell
Copy-Item .env.example .env
```

请在 `.env` 中填写真实的 `JWT_SECRET` 和 `TOKEN_ENCRYPTION_KEY`。不要把真实密钥提交到代码仓库。

环境变量说明：

```text
DATABASE_URL              数据库连接串，开发默认 file:./dev.db
JWT_SECRET                后续 JWT 签名密钥，必须由环境注入
TOKEN_ENCRYPTION_KEY      TokenVault 加密密钥，必须由环境注入
FRONTEND_URL              前端地址，用于 OAuth 回跳和 CORS
API_BASE_URL              后端自身地址，用于生成 OAuth callback URL
PORT                      后端监听端口
NODE_ENV                  development 或 production
```

生成 Prisma Client：

```powershell
npm run prisma:generate
```

初始化开发数据库：

```powershell
npm run prisma:migrate
```

启动开发服务：

```powershell
npm run dev
```

健康检查：

```text
GET http://localhost:3000/health
```

预期返回：

```json
{
  "status": "ok",
  "service": "media-ops-backend"
}
```

## 构建与类型检查

```powershell
npm run typecheck
npm run build
```

## 当前已实现 API

业务接口临时使用 `x-user-id` 请求头隔离用户数据。真实登录接入后，这一层会替换为 JWT 用户上下文。

开发种子用户：

```text
x-user-id: dev-user
```

平台：

```text
GET /api/platforms
```

账号矩阵：

```text
GET /api/accounts
POST /api/accounts
GET /api/accounts/:accountId
PATCH /api/accounts/:accountId
DELETE /api/accounts/:accountId
GET /api/accounts/:accountId/authorization
```

说明：账号删除当前采用归档方式，将 `status` 更新为 `archived`，避免破坏内容、指标和发布记录。账号授权接口只返回授权状态、过期时间、平台信息和 scope，不返回 Token 明文或密文。

选题：

```text
GET /api/topics
POST /api/topics
GET /api/topics/:topicId
PATCH /api/topics/:topicId
DELETE /api/topics/:topicId
```

内容：

```text
GET /api/contents
POST /api/contents
GET /api/contents/:contentId
PATCH /api/contents/:contentId
DELETE /api/contents/:contentId
```

素材：

```text
GET /api/materials
POST /api/materials
GET /api/materials/:materialId
PATCH /api/materials/:materialId
DELETE /api/materials/:materialId
```

指标：

```text
GET /api/metrics
POST /api/metrics
GET /api/metrics/:metricId
PATCH /api/metrics/:metricId
DELETE /api/metrics/:metricId
```

复盘：

```text
GET /api/reviews
POST /api/reviews
GET /api/reviews/:reviewId
PATCH /api/reviews/:reviewId
DELETE /api/reviews/:reviewId
```

操作日志：

```text
GET /api/logs
```

OAuth 样板授权：

```text
POST /oauth/:platform/authorize-url
GET /oauth/:platform/mock-consent
GET /oauth/:platform/callback
POST /accounts/:id/refresh-token
POST /accounts/:id/revoke-authorization
```

也可以使用带 `/api` 前缀的路径：

```text
POST /api/oauth/:platform/authorize-url
POST /api/accounts/:id/refresh-token
POST /api/accounts/:id/revoke-authorization
```

当前 OAuth 是 Mock Provider 样板流程，不调用真实微信、B站、抖音、小红书或视频号 API。后端会生成 `state`，回调时校验 `state`，再生成模拟 `accessToken` 和 `refreshToken`，并使用 `TOKEN_ENCRYPTION_KEY` 加密写入 `TokenVault`。前端只会收到授权状态、平台信息、过期时间和最近刷新时间，不会收到 Token 明文或密文。

平台数据同步：

```text
GET /api/sync/jobs
POST /api/sync/jobs
GET /api/sync/jobs/:jobId
POST /api/sync/jobs/:jobId/retry
```

创建同步任务示例：

```json
{
  "dimension": "account",
  "accountId": "账号ID"
}
```

支持的 `dimension`：

- `platform`：同步指定平台下的账号和内容指标，需要传 `platformId`
- `account`：同步指定账号下的内容指标，需要传 `accountId`
- `content`：同步指定内容在关联账号下的指标，需要传 `contentId`

当前同步使用 Mock PlatformAdapter，不调用真实平台 API。任务创建后会立即执行，并将粉丝数、播放/阅读、点赞、评论、收藏、转发、涨粉和转化写入 `Metric`。真实平台接入后，可以替换 `backend/src/modules/sync/mock-platform-adapter.ts`，再把立即执行升级为 BullMQ 队列。

发布任务：

```text
GET /api/publish/jobs
POST /api/publish/jobs
GET /api/publish/jobs/:jobId
POST /api/publish/jobs/:jobId/execute
POST /api/publish/jobs/:jobId/cancel
POST /api/publish/jobs/:jobId/retry
POST /api/publish/jobs/:jobId/manual-complete
```

创建发布任务示例：

```json
{
  "contentId": "内容ID",
  "accountIds": ["账号ID"],
  "publishMode": "scheduled",
  "scheduledAt": "2026-06-22T12:00:00.000Z",
  "note": "发布备注"
}
```

支持的 `publishMode`：

- `immediate`：创建后立即执行发布任务。
- `scheduled`：创建定时发布任务，后续可通过 `execute` 执行。

当前发布使用 `MockPublishAdapter`：

- 已接入且启用真实平台适配器时，才允许走真实发布。
- 未接入真实发布 API 的平台结果为 `skipped`，前端应提供复制文案、打开后台、查看素材 URL、手动标记已发布等辅助流程。
- 失败项可通过 `retry` 重试。
- 未执行任务可通过 `cancel` 取消。
- 手动发布完成后可通过 `manual-complete` 标记完成。
- 所有发布动作都会写入 `OperationLog`。

## 本地数据库初始化

当前开发环境默认使用 SQLite：

```powershell
$env:DATABASE_URL="file:./dev.db"
npm run db:push
npm run seed
```

如果当前 Windows 环境执行 `npm run db:push` 返回空的 `Schema engine error`，可以使用下面的等价初始化方式：

```powershell
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script |
  npx prisma db execute --stdin --url "file:./prisma/dev.db"

$env:DATABASE_URL="file:./dev.db"
npm run seed
```

如果使用 PostgreSQL，请修改 `.env` 中的 `DATABASE_URL`，并把 `prisma/schema.prisma` 的 datasource provider 从 `sqlite` 改为 `postgresql`。后续生产版本建议把结构化字符串字段升级为 PostgreSQL 的 `jsonb`，并将状态字段升级为数据库 enum 或应用层枚举约束。

## API 快速验证示例

启动后端：

```powershell
$env:DATABASE_URL="file:./dev.db"
$env:JWT_SECRET="local-dev-only"
$env:TOKEN_ENCRYPTION_KEY="local-dev-only"
$env:FRONTEND_URL="http://localhost:5173"
$env:API_BASE_URL="http://localhost:3000"
npm run dev
```

查看平台：

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/platforms"
```

创建账号：

```powershell
$platformId = (Invoke-RestMethod -Uri "http://localhost:3000/api/platforms").data[0].id
$body = @{
  platformId = $platformId
  name = "测试账号"
  positioning = "运营测试"
  followers = 1000
} | ConvertTo-Json

Invoke-RestMethod `
  -Uri "http://localhost:3000/api/accounts" `
  -Method Post `
  -Headers @{ "x-user-id" = "dev-user" } `
  -ContentType "application/json" `
  -Body $body
```

## 安全边界

- 前端不得保存平台密钥、AccessToken 或 RefreshToken。
- 平台 Token 后续必须通过后端 `TokenVault` 加密存储。
- 当前 OAuth、发布、同步模块只保留接口边界，不伪装成已经接入真实平台。
- 删除授权时，后续需要同时撤销平台授权并清理本地 Token 密文。
- `.env`、数据库文件、日志文件和构建产物不得提交到 Git。
- 生产环境必须使用强随机 `JWT_SECRET` 和 `TOKEN_ENCRYPTION_KEY`。

## PostgreSQL 切换说明

当前 `schema.prisma` 使用 SQLite，方便本地开发。如果切换到 PostgreSQL，需要：

1. 将 `datasource db` 的 `provider` 改为 `postgresql`。
2. 将 `.env` 中的 `DATABASE_URL` 改为 PostgreSQL 连接串。
3. 重新执行 Prisma migration。
