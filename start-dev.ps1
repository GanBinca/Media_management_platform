param (
  [int]$PreferredPort = 5173,
  [int]$BackendPort = 3000,
  [string]$HomePath = '/contents'
)

$ErrorActionPreference = 'Stop'

$projectRoot = if ($PSScriptRoot) {
  $PSScriptRoot
} else {
  Split-Path -Parent $MyInvocation.MyCommand.Path
}

$preferredBaseUrl = "http://127.0.0.1:$PreferredPort"
$stdoutLog = Join-Path $projectRoot 'vite-server.log'
$stderrLog = Join-Path $projectRoot 'vite-server-error.log'
$backendStdoutLog = Join-Path $projectRoot 'backend-server.log'
$backendStderrLog = Join-Path $projectRoot 'backend-server-error.log'
$portScanLimit = 8

function Test-ServiceReady {
  param (
    [string]$Url
  )

  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
  } catch {
    return $false
  }
}

function Remove-AnsiCode {
  param (
    [string]$Text
  )

  return $Text -replace "$([char]27)\[[0-9;]*[A-Za-z]", ''
}

function Join-AppUrl {
  param (
    [string]$BaseUrl,
    [string]$Path
  )

  $normalizedPath = if ($Path.StartsWith('/')) { $Path } else { "/$Path" }
  return "$($BaseUrl.TrimEnd('/'))$normalizedPath"
}

function Convert-ToPowerShellString {
  param (
    [string]$Value
  )

  return "'$($Value.Replace("'", "''"))'"
}

function Get-ViteLocalBaseUrl {
  if (-not (Test-Path $stdoutLog)) {
    return ''
  }

  $logContent = Get-Content -Path $stdoutLog -Raw
  $plainLog = Remove-AnsiCode -Text $logContent
  $match = [regex]::Match($plainLog, 'http://(?:localhost|127\.0\.0\.1):(\d+)/')

  if ($match.Success) {
    return $match.Value.TrimEnd('/')
  }

  return ''
}

function Get-ReadyLocalBaseUrl {
  for ($offset = 0; $offset -lt $portScanLimit; $offset += 1) {
    $port = $PreferredPort + $offset
    $baseUrl = "http://127.0.0.1:$port"
    if (Test-ServiceReady -Url $baseUrl) {
      return $baseUrl
    }
  }

  return ''
}

function Get-PowerShellCommand {
  $powerShellCommand = Get-Command powershell.exe -ErrorAction SilentlyContinue
  if ($powerShellCommand) {
    return $powerShellCommand.Source
  }

  throw 'Cannot find powershell.exe.'
}

function Start-DevServer {
  $powerShellPath = Get-PowerShellCommand
  $quotedProjectRoot = Convert-ToPowerShellString -Value $projectRoot
  $viteCommand = Join-Path $projectRoot 'node_modules\.bin\vite.cmd'

  if (-not (Test-Path $viteCommand)) {
    throw "Cannot find Vite command: $viteCommand. Please run npm install in the project folder first."
  }

  $quotedViteCommand = Convert-ToPowerShellString -Value $viteCommand
  $quotedStdoutLog = Convert-ToPowerShellString -Value $stdoutLog
  $quotedStderrLog = Convert-ToPowerShellString -Value $stderrLog
  $apiBaseUrl = "http://127.0.0.1:$BackendPort"
  $quotedApiBaseUrl = Convert-ToPowerShellString -Value $apiBaseUrl
  $devCommand = "Set-Location -LiteralPath $quotedProjectRoot; `$host.UI.RawUI.WindowTitle = 'Media Ops Dev Server'; `$env:VITE_API_BASE_URL = $quotedApiBaseUrl; `$env:VITE_BACKEND_SAMPLE_USER_ID = 'dev-user'; if (Test-Path -LiteralPath $quotedStdoutLog) { Remove-Item -LiteralPath $quotedStdoutLog -Force }; if (Test-Path -LiteralPath $quotedStderrLog) { Remove-Item -LiteralPath $quotedStderrLog -Force }; & $quotedViteCommand --host 127.0.0.1 --port $PreferredPort --clearScreen false *>&1 | Tee-Object -FilePath $quotedStdoutLog"

  Start-Process `
    -FilePath $powerShellPath `
    -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit', '-Command', $devCommand) `
    -WorkingDirectory $projectRoot `
    -WindowStyle Minimized
}

function Start-BackendServer {
  $powerShellPath = Get-PowerShellCommand
  $backendDir = Join-Path $projectRoot 'backend'
  $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue

  if (-not (Test-Path $backendDir)) {
    throw "Cannot find backend directory: $backendDir"
  }

  if (-not $npmCommand) {
    throw 'Cannot find npm.cmd. Please install Node.js first.'
  }

  $quotedBackendDir = Convert-ToPowerShellString -Value $backendDir
  $quotedNpmCommand = Convert-ToPowerShellString -Value $npmCommand.Source
  $quotedStdoutLog = Convert-ToPowerShellString -Value $backendStdoutLog
  $quotedStderrLog = Convert-ToPowerShellString -Value $backendStderrLog
  $apiBaseUrl = "http://127.0.0.1:$BackendPort"
  $quotedApiBaseUrl = Convert-ToPowerShellString -Value $apiBaseUrl
  $backendCommand = "Set-Location -LiteralPath $quotedBackendDir; `$host.UI.RawUI.WindowTitle = 'Media Ops Backend'; `$env:PORT = '$BackendPort'; `$env:API_BASE_URL = $quotedApiBaseUrl; if (Test-Path -LiteralPath $quotedStdoutLog) { Remove-Item -LiteralPath $quotedStdoutLog -Force }; if (Test-Path -LiteralPath $quotedStderrLog) { Remove-Item -LiteralPath $quotedStderrLog -Force }; & $quotedNpmCommand run dev *>&1 | Tee-Object -FilePath $quotedStdoutLog"

  Start-Process `
    -FilePath $powerShellPath `
    -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit', '-Command', $backendCommand) `
    -WorkingDirectory $backendDir `
    -WindowStyle Minimized
}

Set-Location -LiteralPath $projectRoot

$backendHealthUrl = "http://127.0.0.1:$BackendPort/health"
if (-not (Test-ServiceReady -Url $backendHealthUrl)) {
  Start-BackendServer
}

$readyBaseUrl = Get-ReadyLocalBaseUrl
if ($readyBaseUrl) {
  Start-Process (Join-AppUrl -BaseUrl $readyBaseUrl -Path $HomePath)
  exit 0
}

Start-DevServer

for ($index = 0; $index -lt 80; $index += 1) {
  $detectedBaseUrl = Get-ViteLocalBaseUrl

  if ($detectedBaseUrl -and (Test-ServiceReady -Url $detectedBaseUrl)) {
    Start-Process (Join-AppUrl -BaseUrl $detectedBaseUrl -Path $HomePath)
    exit 0
  }

  if (Test-ServiceReady -Url $preferredBaseUrl) {
    Start-Process (Join-AppUrl -BaseUrl $preferredBaseUrl -Path $HomePath)
    exit 0
  }

  $readyBaseUrl = Get-ReadyLocalBaseUrl
  if ($readyBaseUrl) {
    Start-Process (Join-AppUrl -BaseUrl $readyBaseUrl -Path $HomePath)
    exit 0
  }

  Start-Sleep -Seconds 1
}

Write-Host 'Vite startup timed out. Please check the logs.' -ForegroundColor Red
Write-Host "Project root: $projectRoot"
Write-Host "Stdout log: $stdoutLog"
Write-Host "Stderr log: $stderrLog"

if (Test-Path $stderrLog) {
  $errorContent = Get-Content -Path $stderrLog -Raw
  if ($errorContent.Trim()) {
    Write-Host ''
    Write-Host 'Stderr log content:' -ForegroundColor Yellow
    Write-Host $errorContent
  }
}

Read-Host 'Press Enter to exit'
exit 1
