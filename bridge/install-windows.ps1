# Installs the Beeper bridge to run on its own on Windows: it starts when you sign in (after
# Beeper Desktop has had time to open), runs hidden, restarts itself if it stops, and writes
# bridge.log in this folder. No more `npm start`.
#
#   Install / update:  powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
#   Remove:            powershell -ExecutionPolicy Bypass -File .\install-windows.ps1 -Uninstall
#
# A per-user sign-in task (not a SYSTEM service) because Beeper Desktop's API only runs while
# you are signed in. For a fully unattended PC, also turn on automatic sign-in and Beeper's
# "Open at login".
param([switch]$Uninstall, [string]$TaskName = "Aftersales WhatsApp Bridge")
$ErrorActionPreference = "Stop"
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}
# Stop any bridge already running from this folder (an old `npm start` window or a previous install).
Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='cmd.exe'" |
  Where-Object { $_.CommandLine -and ($_.CommandLine -like "*index.mjs*" -or $_.CommandLine -like "*run-bridge.cmd*") -and $_.CommandLine -like "*$dir*" -or ($_.CommandLine -like "*--env-file=.env index.mjs*") } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if ($Uninstall) { Write-Host "Removed '$TaskName'. Start it by hand with: npm start"; exit 0 }

$node = (Get-Command node -ErrorAction Stop).Source
if (-not (Test-Path (Join-Path $dir ".env"))) { throw "No .env in $dir. Copy .env.example to .env and fill it in first." }
Push-Location $dir
try { npm install --omit=dev --no-audit --no-fund | Out-Host } finally { Pop-Location }

# Runner: keeps the bridge alive (restarts 10 s after any exit) and logs to bridge.log.
$runner = Join-Path $dir "run-bridge.cmd"
@"
@echo off
cd /d "$dir"
:loop
echo [%date% %time%] starting bridge>> bridge.log
"$node" --env-file=.env index.mjs >> bridge.log 2>&1
echo [%date% %time%] bridge stopped, restarting in 10 s>> bridge.log
timeout /t 10 /nobreak >nul
goto loop
"@ | Set-Content -Encoding ASCII $runner
# Hidden launcher, so no console window sits on the desktop.
$vbs = Join-Path $dir "run-bridge-hidden.vbs"
"CreateObject(""WScript.Shell"").Run """"""$runner"""""", 0, False" | Set-Content -Encoding ASCII $vbs

$action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbs`"" -WorkingDirectory $dir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$trigger.Delay = "PT45S"   # give Beeper Desktop time to start
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description "Sends Aftersales OS WhatsApp messages through Beeper Desktop. Folder: $dir" | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Host "Installed '$TaskName'. It is running now and starts by itself at every sign-in."
Write-Host "Log: $(Join-Path $dir 'bridge.log')"
