# 抖音商用 SaaS 部署说明

这份说明面向平台方、部署人员和开发者。普通 SaaS 用户不需要阅读或填写这里的密钥。

如果当前只有个人主体，且不能创建网站应用，请不要继续配置抖音 Client Key 或 Client Secret。抖音真实 OAuth/发布需要企业主体或个体工商户主体开通后再启用。

## 商用接入模型

商用 SaaS 里只有一个平台方统一配置的抖音开放平台应用：

- `DOUYIN_CLIENT_KEY`：平台方应用编号，只配置在服务端环境变量。
- `DOUYIN_CLIENT_SECRET`：平台方应用密钥，只配置在服务端环境变量，不能进入前端，不能按账号保存。
- `DOUYIN_AUTH_SCOPES`：平台方应用申请的授权范围，例如 `user_info,video.upload,video.create`。
- callback URL：平台方把后端回调地址填到抖音开放平台应用里。

每个 SaaS 用户只做一件事：在账号矩阵点击“绑定抖音账号”，跳转到抖音官方 OAuth 页面，由用户自己登录、扫码并确认授权。

## 用户账号和平台密钥的边界

平台密钥是平台级配置，不属于任何用户账号：

- 普通用户永远不填写 Client Key。
- 普通用户永远不填写 Client Secret。
- 普通用户永远不填写抖音密码、短信验证码、Cookie 或 Session。
- 每个用户、每个抖音账号各自生成授权记录。
- 每条授权记录的 access token 和 refresh token 只写入后端 TokenVault。
- 前端只展示授权状态，例如“可绑定”“已授权”“授权过期”“可发布”。

## 账号导入边界

账号导入只能导入业务信息：

- 平台
- 账号名称
- 账号备注
- 账号定位
- 分组
- 标签或负责人等运营信息

账号导入不能包含：

- 抖音账号密码
- 短信验证码
- Cookie
- Session
- Client Secret
- access token
- refresh token

## 平台管理员部署步骤

1. 在抖音开放平台创建或选择网站应用。
2. 在应用总览复制 Client Key 和 Client Secret。
3. 在服务端环境变量配置 `DOUYIN_CLIENT_KEY` 和 `DOUYIN_CLIENT_SECRET`。
4. 配置 `DOUYIN_AUTH_SCOPES=user_info,video.upload,video.create`。
5. 把系统显示的 callback URL 填入抖音开放平台应用。
6. 申请或确认 `user_info`、`video.upload`、`video.create` 权限。
7. 部署后由普通用户自行点击“绑定抖音账号”完成授权。

## 普通用户使用流程

1. 打开账号矩阵。
2. 新增或选择一个抖音账号。
3. 点击“绑定抖音账号”。
4. 在抖音官方页面登录、扫码并确认授权。
5. 返回系统后查看状态：已授权、授权过期、可发布或仅辅助发布。

普通用户不需要，也不应该把任何抖音账号密码、验证码或平台密钥交给系统管理员、客服或聊天窗口。
