param()

# 平台管理员/开发者配置工具：用于把抖音开放平台应用配置写入本机服务端环境变量。
# 普通 SaaS 用户不需要运行本脚本，也不应该填写抖音账号密码、验证码、Cookie 或 Session。
# 如果当前仍是个人主体，无法创建网站应用，请不要运行本脚本；先使用辅助发布。

$ErrorActionPreference = 'Stop'

$projectRoot = if ($PSScriptRoot) {
  $PSScriptRoot
} else {
  Split-Path -Parent $MyInvocation.MyCommand.Path
}

$backendRoot = Join-Path $projectRoot 'backend'
$rootEnvPath = Join-Path $projectRoot '.env'
$backendEnvPath = Join-Path $backendRoot '.env'

function Read-EnvFile {
  param([string]$Path)

  $map = @{}
  if (-not (Test-Path -LiteralPath $Path)) {
    return $map
  }

  foreach ($line in Get-Content -LiteralPath $Path) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#') -or -not $trimmed.Contains('=')) {
      continue
    }

    $parts = $trimmed.Split('=', 2)
    $name = $parts[0].Trim()
    $value = $parts[1].Trim().Trim('"')
    if ($name) {
      $map[$name] = $value
    }
  }

  return $map
}

function Read-TextWithDefault {
  param(
    [string]$Prompt,
    [string]$DefaultValue
  )

  $suffix = if ($DefaultValue) { " [$DefaultValue]" } else { '' }
  $value = Read-Host "$Prompt$suffix"
  if ($value.Trim()) {
    return $value.Trim()
  }
  return $DefaultValue
}

function Read-SecretWithExisting {
  param([bool]$HasExisting)

  $hint = if ($HasExisting) { ' (press Enter to keep existing value)' } else { '' }
  $secure = Read-Host "Enter Douyin Client Secret$hint" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

function Quote-EnvValue {
  param([string]$Value)
  return '"' + $Value.Replace('\', '\\').Replace('"', '\"') + '"'
}

function Write-EnvFile {
  param(
    [string]$Path,
    [hashtable]$Values,
    [string[]]$Order
  )

  $lines = foreach ($name in $Order) {
    if ($Values.ContainsKey($name)) {
      "$name=$(Quote-EnvValue -Value ([string]$Values[$name]))"
    }
  }

  Set-Content -LiteralPath $Path -Value $lines -Encoding UTF8
}

function New-LocalSecret {
  return [Convert]::ToBase64String([Guid]::NewGuid().ToByteArray()) + [Convert]::ToBase64String([Guid]::NewGuid().ToByteArray())
}

function Get-ExistingOrDefault {
  param(
    [hashtable]$Map,
    [string]$Name,
    [string]$DefaultValue
  )

  if ($Map.ContainsKey($Name) -and [string]$Map[$Name]) {
    return [string]$Map[$Name]
  }

  return $DefaultValue
}

$rootEnv = Read-EnvFile -Path $rootEnvPath
$backendEnv = Read-EnvFile -Path $backendEnvPath

Write-Host ''
Write-Host 'Douyin platform admin setup wizard' -ForegroundColor Cyan
Write-Host 'For platform admins/developers only. Ordinary SaaS users should not run this script.' -ForegroundColor Yellow
Write-Host 'If your Douyin Open Platform account is personal-only and cannot create a website app, do not continue. Use assisted publishing for now.' -ForegroundColor Yellow
Write-Host 'Do not enter Douyin account password, SMS code, Cookie, or Session here.' -ForegroundColor Yellow
Write-Host ''

$enterpriseReady = Read-TextWithDefault -Prompt 'Do you already have an enterprise/sole-proprietor Douyin website app? Type YES to configure real OAuth' -DefaultValue 'NO'
if ($enterpriseReady -ne 'YES') {
  Write-Host ''
  Write-Host 'Douyin real OAuth/publishing is not enabled. Keep using assisted publishing for now.' -ForegroundColor Yellow
  Write-Host 'No Client Key or Client Secret was requested or written.'
  exit 0
}

$frontendUrl = Read-TextWithDefault -Prompt 'Enter frontend URL' -DefaultValue (Get-ExistingOrDefault -Map $backendEnv -Name 'FRONTEND_URL' -DefaultValue 'http://localhost:5173')
$backendUrl = Read-TextWithDefault -Prompt 'Enter backend URL' -DefaultValue (Get-ExistingOrDefault -Map $backendEnv -Name 'API_BASE_URL' -DefaultValue 'http://localhost:3000')
$clientKey = Read-TextWithDefault -Prompt 'Enter Douyin Client Key' -DefaultValue (Get-ExistingOrDefault -Map $backendEnv -Name 'DOUYIN_CLIENT_KEY' -DefaultValue '')
$clientSecretInput = Read-SecretWithExisting -HasExisting ([bool]($backendEnv['DOUYIN_CLIENT_SECRET']))
$clientSecret = if ($clientSecretInput.Trim()) { $clientSecretInput.Trim() } else { Get-ExistingOrDefault -Map $backendEnv -Name 'DOUYIN_CLIENT_SECRET' -DefaultValue '' }
$scopes = Read-TextWithDefault -Prompt 'Enter Douyin auth scopes' -DefaultValue (Get-ExistingOrDefault -Map $backendEnv -Name 'DOUYIN_AUTH_SCOPES' -DefaultValue 'user_info,video.upload,video.create')

$rootValues = @{
  VITE_USE_MOCK = 'false'
  VITE_API_BASE_URL = "$($backendUrl.TrimEnd('/'))/api"
  VITE_BACKEND_SAMPLE_USER_ID = Get-ExistingOrDefault -Map $rootEnv -Name 'VITE_BACKEND_SAMPLE_USER_ID' -DefaultValue 'dev-user'
}

$backendValues = @{
  DATABASE_URL = Get-ExistingOrDefault -Map $backendEnv -Name 'DATABASE_URL' -DefaultValue 'file:./dev.db'
  JWT_SECRET = if ($backendEnv['JWT_SECRET']) { $backendEnv['JWT_SECRET'] } else { New-LocalSecret }
  TOKEN_ENCRYPTION_KEY = if ($backendEnv['TOKEN_ENCRYPTION_KEY']) { $backendEnv['TOKEN_ENCRYPTION_KEY'] } else { New-LocalSecret }
  FRONTEND_URL = $frontendUrl
  API_BASE_URL = $backendUrl
  DOUYIN_CLIENT_KEY = $clientKey
  DOUYIN_CLIENT_SECRET = $clientSecret
  DOUYIN_AUTH_SCOPES = $scopes
  DOUYIN_ENTERPRISE_ENABLED = 'true'
  PORT = Get-ExistingOrDefault -Map $backendEnv -Name 'PORT' -DefaultValue '3000'
  NODE_ENV = Get-ExistingOrDefault -Map $backendEnv -Name 'NODE_ENV' -DefaultValue 'development'
}

Write-EnvFile -Path $rootEnvPath -Values $rootValues -Order @(
  'VITE_USE_MOCK',
  'VITE_API_BASE_URL',
  'VITE_BACKEND_SAMPLE_USER_ID'
)

Write-EnvFile -Path $backendEnvPath -Values $backendValues -Order @(
  'DATABASE_URL',
  'JWT_SECRET',
  'TOKEN_ENCRYPTION_KEY',
  'FRONTEND_URL',
  'API_BASE_URL',
  'DOUYIN_CLIENT_KEY',
  'DOUYIN_CLIENT_SECRET',
  'DOUYIN_AUTH_SCOPES',
  'DOUYIN_ENTERPRISE_ENABLED',
  'PORT',
  'NODE_ENV'
)

Write-Host ''
Write-Host 'Config files written:' -ForegroundColor Green
Write-Host "Root .env: $rootEnvPath"
Write-Host "Backend .env: $backendEnvPath"
Write-Host ''
Write-Host 'Safe summary:' -ForegroundColor Cyan
Write-Host "Client Key: $(if ($clientKey) { 'filled' } else { 'empty' })"
Write-Host "Client Secret: $(if ($clientSecret) { 'filled (hidden)' } else { 'empty' })"
Write-Host "Scopes: $scopes"
Write-Host 'Enterprise website app enabled: true'
Write-Host ''
Write-Host 'Next: restart frontend and backend, then open Settings -> Douyin setup and click recheck.'
Write-Host 'Ordinary users only need to click Bind Douyin Account in the account matrix.'
