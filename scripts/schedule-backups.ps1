$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$node=(Get-Command node.exe).Source
$name='CricCore Supabase encrypted backup'
$action=New-ScheduledTaskAction -Execute $node -Argument 'scripts/pg-backup.mjs daily' -WorkingDirectory $root
$trigger=New-ScheduledTaskTrigger -Daily -At '19:00'
$principal=New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 30)
if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'The backup job already exists.'}
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Encrypted CricCore schema backup with Sunday restore verification.'
