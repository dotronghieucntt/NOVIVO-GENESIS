[CmdletBinding()]
param(
    [ValidateSet('install', 'verify', 'status', 'start', 'stop', 'uninstall')]
    [string]$Action = 'status'
)

$ErrorActionPreference = 'Stop'
$TaskName = 'NOVIVO GENESIS Watchdog Boot'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Python = Join-Path $Root 'backend\venv\Scripts\python.exe'
$Watchdog = Join-Path $Root 'backend\watchdog_tray.py'
$Cloudflared = @(
    'C:\Program Files\cloudflared\cloudflared.exe',
    'C:\Program Files (x86)\cloudflared\cloudflared.exe',
    (Join-Path $env:USERPROFILE 'cloudflared\cloudflared.exe')
) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
if (-not $Cloudflared) { $Cloudflared = 'C:\Program Files\cloudflared\cloudflared.exe' }
$TunnelConfig = Join-Path $Root '.cloudflared\genesis.yml'

function Test-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Assert-Runtime {
    foreach ($path in @($Python, $Watchdog, $Cloudflared, $TunnelConfig, (Join-Path $Root 'frontend\package.json'))) {
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing runtime file: $path" }
    }
}

function Assert-Administrator {
    if (-not (Test-Administrator)) { throw 'Run this script from an Administrator PowerShell.' }
}

function Get-WatchdogTask {
    Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
}

switch ($Action) {
    'install' {
        Assert-Administrator
        Assert-Runtime
        $taskAction = New-ScheduledTaskAction -Execute $Python -Argument ('"{0}" --headless' -f $Watchdog) -WorkingDirectory $Root
        $trigger = New-ScheduledTaskTrigger -AtStartup
        $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
        $settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
            -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable `
            -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
        Register-ScheduledTask -TaskName $TaskName -Action $taskAction -Trigger $trigger `
            -Principal $principal -Settings $settings -Description 'Runs NOVIVO GENESIS before Windows sign-in.' -Force | Out-Null
        Write-Host "Installed: $TaskName"
    }
    'verify' {
        $task = Get-WatchdogTask
        if (-not $task) { throw "Task not installed: $TaskName" }
        $errors = @()
        if ($task.Principal.UserId -notin @('SYSTEM', 'NT AUTHORITY\SYSTEM')) { $errors += 'principal is not SYSTEM' }
        if ($task.Principal.RunLevel -ne 'Highest') { $errors += 'run level is not Highest' }
        if ($task.Triggers.CimClass.CimClassName -notcontains 'MSFT_TaskBootTrigger') { $errors += 'BootTrigger missing' }
        if ($task.Actions.Execute -ne $Python) { $errors += 'wrong executable' }
        if ($task.Actions.Arguments -notmatch [regex]::Escape($Watchdog)) { $errors += 'wrong watchdog argument' }
        if ($task.Actions.WorkingDirectory -ne $Root) { $errors += 'wrong working directory' }
        if ($task.Settings.MultipleInstances -ne 'IgnoreNew') { $errors += 'multiple-instance policy is not IgnoreNew' }
        if ($errors.Count) { throw ($errors -join '; ') }
        Write-Host "Verified: SYSTEM + Highest + BootTrigger + correct action + IgnoreNew"
    }
    'status' {
        $task = Get-WatchdogTask
        if (-not $task) { Write-Host 'Not installed'; exit 1 }
        $info = Get-ScheduledTaskInfo -TaskName $TaskName
        $task | Select-Object TaskName, State
        $info | Select-Object LastRunTime, LastTaskResult, NextRunTime
    }
    'start' { Assert-Administrator; Start-ScheduledTask -TaskName $TaskName; Write-Host 'Started' }
    'stop' { Assert-Administrator; Stop-ScheduledTask -TaskName $TaskName; Write-Host 'Stopped' }
    'uninstall' {
        Assert-Administrator
        $task = Get-WatchdogTask
        if ($task) { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false }
        Write-Host 'Uninstalled'
    }
}
