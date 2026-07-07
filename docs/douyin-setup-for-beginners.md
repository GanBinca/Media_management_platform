# 抖音平台管理员/开发者本地配置指南

这份说明写给平台管理员、部署人员和开发者。普通 SaaS 用户不需要运行脚本，也不需要填写 Client Key 或 Client Secret；普通用户只需要在账号矩阵点击“绑定抖音账号”，然后在抖音官方页面授权。

如果当前抖音开放平台还是个人主体，且只能创建小程序、小游戏、直播小玩法，请先不要运行本配置脚本，也不要继续填写 Client Key 或 Client Secret。当前阶段请阅读 `docs/commercial-douyin-requirements.md`，先使用辅助发布。

## 先记住三件安全规则

1. 不要把你的抖音账号密码、短信验证码、Cookie、Session 发给任何人，也不要填到这个系统里。
2. `DOUYIN_CLIENT_SECRET` 只应该保存在服务端 `.env` 文件里，不要发到聊天里，也不要提交到 Git。
3. 真实授权必须通过页面里的“绑定抖音账号”按钮跳转到抖音官方页面，由用户自己登录、扫码并确认。

## 这些配置分别是什么

`DOUYIN_CLIENT_KEY` 是抖音开放平台给平台方应用的编号。它用来告诉抖音：现在发起授权的是这个 SaaS 平台的应用。

`DOUYIN_CLIENT_SECRET` 是平台方应用的密钥。它不是抖音账号密码，但同样需要保密。后端会用它和抖音交换授权 token，前端页面不会展示具体值，普通用户也不应该接触它。

`DOUYIN_AUTH_SCOPES` 是平台方应用希望向抖音申请的权限。本项目默认需要：

- `user_info`：读取授权账号的基础信息。
- `video.upload`：自动上传视频素材。
- `video.create`：自动创建并发布视频。

如果缺少 `video.upload` 或 `video.create`，系统会明确显示“仅辅助发布”，不会假装已经真实发布。

## 去哪里找到 Client Key 和 Client Secret

1. 打开抖音开放平台，进入开发者后台。
2. 创建一个新应用，或选择已经创建好的网站应用。
3. 在应用总览、基础信息或凭证区域里找到 `Client Key` 和 `Client Secret`。
4. 平台管理员复制这两个值，稍后粘贴到本地配置脚本里。

官方文档入口：<https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/list>

## 配置授权回调地址

打开本项目的“设置 -> 抖音接入”页面，页面会显示当前 callback URL。这个页面是平台管理员/开发者检查平台统一配置用的，不是普通用户绑定账号的入口。

把这个 callback URL 复制到抖音开放平台应用的“授权回调地址”或类似配置项里。地址必须和页面显示的一致，否则抖音授权完成后可能回不到本系统。

本地常见地址类似：

```text
http://localhost:3000/oauth/douyin/callback
```

实际请以页面显示为准。

## 运行一键配置脚本

平台管理员在项目根目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-douyin-env.ps1
```

脚本会依次询问：

- 抖音 Client Key
- 抖音 Client Secret
- 前端地址，默认 `http://localhost:5173`
- 后端地址，默认 `http://localhost:3000`
- scopes，默认 `user_info,video.upload,video.create`

脚本会自动写入：

- 根目录 `.env`
- `backend/.env`

脚本不会打印完整 `DOUYIN_CLIENT_SECRET`，只会显示“已填写 / 未填写”。普通用户不需要运行这个脚本。

## 本地验收步骤

1. 启动后端。

```powershell
cd backend
npm run dev
```

2. 启动前端。

```powershell
npm run dev
```

3. 打开“设置 -> 抖音接入”，点击“重新检查”。

页面会检查：

- 后端 `/health` 是否正常。
- 前端是否能请求后端。
- 抖音授权 URL 是否能生成。
- 缺少哪些配置。
- callback URL 是什么。
- 当前是否可以点击“抖音授权”。

4. 回到账号矩阵，查看抖音账号状态。

状态含义：

- “平台未配置”：平台方还没有配置抖音开放平台应用、后端地址或后端未启动。
- “可绑定”：配置齐了，普通用户可以点击“绑定抖音账号”跳转到抖音官方页面。
- “已授权”：账号已经完成 OAuth 授权。
- “授权过期”：该账号需要重新授权。
- “可发布”：账号已授权，且具备上传和发布权限。
- “仅辅助发布”：缺少上传或发布权限，系统不会假成功。

## 你需要自己完成的事情

- 平台管理员去抖音开放平台创建或选择一个网站应用。
- 平台管理员从应用总览复制 Client Key 和 Client Secret。
- 平台管理员把页面显示的 callback URL 填进抖音开放平台。
- 平台管理员申请或确认 `user_info`、`video.upload`、`video.create` 权限。
- 普通用户在浏览器里点击抖音官方授权，不要把账号密码、验证码、Cookie、Session、Client Secret 给任何人。
