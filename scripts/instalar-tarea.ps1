# Registra una tarea programada de Windows que sube tus colecciones de Steam a GitHub
# al iniciar sesión y cada 10 minutos. Ejecutar una vez:  powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea.ps1
$repo = Split-Path -Parent $PSScriptRoot
$python = (Get-Command pythonw.exe -ErrorAction SilentlyContinue).Source
if (-not $python) { $python = (Get-Command python.exe).Source }

$action = New-ScheduledTaskAction -Execute $python -Argument "`"$repo\scripts\sync-colecciones.py`"" -WorkingDirectory $repo
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$cada10 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 10)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)

Register-ScheduledTask -TaskName "Vitrina - Colecciones Steam" -Action $action -Trigger $logon, $cada10 -Settings $settings -Description "Sube las colecciones de Steam a La Vitrina de Alvaro" -Force | Out-Null
Write-Host "Tarea 'Vitrina - Colecciones Steam' registrada (al iniciar sesión y cada 10 minutos)."
