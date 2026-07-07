param()

$ErrorActionPreference = 'Stop'

$projectRoot = if ($PSScriptRoot) {
  $PSScriptRoot
} else {
  Split-Path -Parent $MyInvocation.MyCommand.Path
}

$backendDir = Join-Path $projectRoot 'backend'
$envPath = Join-Path $backendDir '.env'
$gitignorePath = Join-Path $projectRoot '.gitignore'

if (-not (Test-Path $backendDir)) {
  throw "Cannot find backend directory. Please run this script from the project root."
}

if (-not (Test-Path $gitignorePath)) {
  throw "Cannot find .gitignore in project root."
}

$gitignore = Get-Content -Path $gitignorePath -Raw
if ($gitignore -notmatch '(?m)^\.env$' -or $gitignore -notmatch '(?m)^backend/\.env$') {
  throw ".env or backend/.env is not ignored by Git. Please fix .gitignore before writing secrets."
}

Write-Host '此脚本仅供平台管理员使用。' -ForegroundColor Yellow
Write-Host '它会把通义千问/阿里云百炼 API Key 写入 backend/.env，不会暴露给前端用户。'
Write-Host ''

$secureKey = Read-Host '请输入通义千问/阿里云百炼 API Key' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
  $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if ([string]::IsNullOrWhiteSpace($apiKey)) {
  throw 'AI_API_KEY cannot be empty.'
}

if (-not (Test-Path $envPath)) {
  New-Item -Path $envPath -ItemType File -Force | Out-Null
}

$lines = @(Get-Content -Path $envPath -ErrorAction SilentlyContinue)
$updates = [ordered]@{
  AI_PROVIDER = 'tongyi'
  AI_API_KEY = $apiKey.Trim()
  AI_MODEL = 'qwen-plus'
  AI_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
  AI_FEATURE_ENABLED = 'true'
  AI_DAILY_LIMIT_PER_USER = '20'
}

function Convert-ToEnvLine {
  param (
    [string]$Name,
    [string]$Value
  )

  $escaped = $Value.Replace('\', '\\').Replace('"', '\"')
  return "$Name=""$escaped"""
}

$nextLines = New-Object System.Collections.Generic.List[string]
$updatedNames = New-Object System.Collections.Generic.HashSet[string]

foreach ($line in $lines) {
  $matched = [regex]::Match($line, '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=')
  if ($matched.Success -and $updates.Contains($matched.Groups[1].Value)) {
    $name = $matched.Groups[1].Value
    $nextLines.Add((Convert-ToEnvLine -Name $name -Value $updates[$name]))
    [void]$updatedNames.Add($name)
  } else {
    $nextLines.Add($line)
  }
}

foreach ($name in $updates.Keys) {
  if (-not $updatedNames.Contains($name)) {
    $nextLines.Add((Convert-ToEnvLine -Name $name -Value $updates[$name]))
  }
}

Set-Content -Path $envPath -Value $nextLines -Encoding UTF8

Write-Host ''
Write-Host '通义 API Key 已配置，已写入 backend/.env。' -ForegroundColor Green
Write-Host '当前模型：qwen-plus'
Write-Host '请勿将 API Key 发送给用户或提交到 Git。' -ForegroundColor Yellow
