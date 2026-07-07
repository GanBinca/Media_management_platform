# 平台 AI 服务配置说明

本文档给平台管理员和开发者使用，普通用户不需要阅读或操作。

## 定位

通义千问/阿里云百炼 API Key 是平台方统一配置的服务密钥，不是用户的阿里云账号密码，也不是普通用户需要填写的配置。

普通用户只能通过网站自己的后端接口使用 AI 生成功能，不能看到、填写或修改 `AI_API_KEY`。

## 配置步骤

1. 在项目根目录打开 PowerShell。
2. 运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-ai-env.ps1
```

3. 按提示输入通义千问/阿里云百炼 API Key。输入时不会明文回显。
4. 脚本会写入或更新 `backend/.env`，并保留原有数据库、登录、抖音等配置。

写入变量：

```env
AI_PROVIDER=tongyi
AI_API_KEY=你的通义 API Key
AI_MODEL=qwen-plus
AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
AI_FEATURE_ENABLED=true
AI_DAILY_LIMIT_PER_USER=20
```

## 安全要求

- 只能把 Key 写入 `backend/.env`。
- 不要把 Key 写入前端 `.env`。
- 不要创建 `VITE_AI_API_KEY`。
- 不要把 Key 发给用户。
- 不要提交 `.env` 或 `backend/.env` 到 Git。
- 当前 `.gitignore` 应继续排除 `.env` 和 `backend/.env`。

## 调整模型和额度

默认模型为 `qwen-plus`。如需更换模型，直接修改 `backend/.env`：

```env
AI_MODEL=qwen-plus
```

如需使用其他百炼地域或兼容地址，可修改：

```env
AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
```

每个用户每日生成次数默认 20 次，可修改：

```env
AI_DAILY_LIMIT_PER_USER=20
```

## 成本提醒

通义千问/阿里云百炼额度有限。商用、用户增长或高频使用后，可能产生费用。上线前请在阿里云百炼控制台确认额度、计费和风控策略。

## 管理员提示

- “AI 服务未配置，请运行 setup-ai-env.ps1 并填写通义 API Key。”
- “通义 API Key 已配置。”
- “当前模型：xxx。”
- “请勿将 API Key 发送给用户或提交到 Git。”
