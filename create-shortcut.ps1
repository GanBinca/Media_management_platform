param (
  [switch]$AddToStartup,
  [string]$HomePath = '/contents'
)

$ErrorActionPreference = 'Stop'

$projectRoot = if ($PSScriptRoot) {
  $PSScriptRoot
} else {
  Split-Path -Parent $MyInvocation.MyCommand.Path
}

$startScript = Join-Path $projectRoot 'start-dev.ps1'
$shortcutName = -join @(
  [char]0x5185,
  [char]0x5BB9,
  [char]0x95ED,
  [char]0x73AF,
  [char]0x8FD0,
  [char]0x8425,
  [char]0x5DE5,
  [char]0x4F5C,
  [char]0x53F0,
  '.lnk'
)

if (-not (Test-Path $startScript)) {
  throw "Cannot find start script: $startScript"
}

function New-WorkbenchShortcut {
  param (
    [string]$ShortcutPath,
    [string]$StartScriptPath,
    [string]$WorkingDirectory
  )

  $powerShellPath = (Get-Command powershell.exe).Source
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($ShortcutPath)
  $shortcut.TargetPath = $powerShellPath
  $shortcut.Arguments = @(
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    ('"{0}"' -f $StartScriptPath),
    '-PreferredPort',
    '5173',
    '-HomePath',
    ('"{0}"' -f $HomePath)
  ) -join ' '
  $shortcut.WorkingDirectory = $WorkingDirectory
  $shortcut.IconLocation = "$powerShellPath,0"
  $shortcut.Description = 'Start media operations local preview'
  $shortcut.WindowStyle = 7
  $shortcut.Save()
}

$desktopPath = [Environment]::GetFolderPath('Desktop')
$desktopShortcut = Join-Path $desktopPath $shortcutName
New-WorkbenchShortcut -ShortcutPath $desktopShortcut -StartScriptPath $startScript -WorkingDirectory $projectRoot

Write-Host "Created desktop shortcut: $desktopShortcut" -ForegroundColor Green

if ($AddToStartup) {
  $startupPath = [Environment]::GetFolderPath('Startup')
  $startupShortcut = Join-Path $startupPath $shortcutName
  New-WorkbenchShortcut -ShortcutPath $startupShortcut -StartScriptPath $startScript -WorkingDirectory $projectRoot
  Write-Host "Created startup shortcut: $startupShortcut" -ForegroundColor Green
}

Write-Host ''
Write-Host 'Usage:'
Write-Host '1. Double-click the desktop shortcut to start the project and open the browser.'
Write-Host '2. To manage page display preferences directly, run:'
Write-Host '   powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1 -HomePath "/settings?tab=display"'
Write-Host '3. To enable startup launch, run this command from the project folder:'
Write-Host '   powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1 -AddToStartup'
Write-Host '4. If you are outside the project folder, use the full script path.'
