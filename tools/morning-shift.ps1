# Morning shift: the agent wakes up, checks the factory, and writes a short report.
# Registered to run every day at 08:00 by tools/schedule-morning.ps1.
# Read-only on purpose: the plan agent has no edit tools, so an unattended run
# cannot change code, push, or spend money.

$repo = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$logDir = Join-Path $repo "data\logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("morning-" + (Get-Date -Format "yyyy-MM-dd") + ".log")

# Two triggers (08:00 and at logon) can both fire on the same day. Only work once.
if ((Test-Path $log) -and (Select-String -Path $log -Pattern "morning shift finished" -Quiet)) {
    exit 0
}

function Write-Morning([string]$text) {
    $line = "$(Get-Date -Format 'HH:mm:ss')  $text"
    $line | Out-File -FilePath $log -Append -Encoding utf8
}

# The desktop app updates its CLI in versioned folders; take the newest one.
$candidates = Get-ChildItem "$env:APPDATA\ai.opencode.desktop\cli" -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name
$cli = $null
if ($candidates) {
    $cli = Join-Path $candidates[-1].FullName "opencode-cli.exe"
}
if (-not $cli -or -not (Test-Path $cli)) {
    $cmd = Get-Command opencode -ErrorAction SilentlyContinue
    if ($cmd) { $cli = $cmd.Source }
}
if (-not $cli -or -not (Test-Path $cli)) {
    Write-Morning "FAILED: could not find opencode-cli.exe"
    exit 1
}

Write-Morning "morning shift starting (cli: $cli)"

$prompt = @"
Morning shift. Work in this repository.
1. Read data/videos.jsonl and queue/ - report the last five renders, their status,
   and anything that failed or looks stale.
2. Check the latest GitHub Actions runs for dagoatjr7-lab/whatif-factory and name
   the first failed step, if any.
3. Say in five lines or fewer what needs the owner today.
Print the report. Do not edit files, do not push, do not spend money.
"@

Set-Location $repo

# Native commands write progress to stderr. PowerShell 5.1 turns that into a
# terminating error when ErrorActionPreference is Stop, which killed the first
# version of this task with no output at all.
$ErrorActionPreference = "Continue"
# Cheap model on purpose: this only reads logs and writes a five-line report.
& $cli run --model opencode-go/claude-haiku-5-5 --agent plan --auto --title "Morning shift" $prompt 2>&1 |
    ForEach-Object { "$(Get-Date -Format 'HH:mm:ss')  $_" } |
    Out-File -FilePath $log -Append -Encoding utf8
$code = $LASTEXITCODE

Write-Morning "morning shift finished (exit $code)"
exit $code
