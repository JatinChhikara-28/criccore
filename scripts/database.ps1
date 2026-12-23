param([ValidateSet('backup','verify','restore','daily','schedule','stop','repair','status')] [string]$Action='status',[string]$File)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$root=(Resolve-Path .local-mysql).Path
$bin='C:\Program Files\MySQL\MySQL Server 8.0\bin'
$dir="$root\backups"
$server="$bin\mysqld.exe"
$admin="--defaults-extra-file=$root\admin.ini"
function Assert-Result { if($LASTEXITCODE){throw "Database command failed ($LASTEXITCODE)."} }
function Test-Listening([int]$port) {
 return [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port
}
function Get-SnapshotDigest([string]$path){
 $algorithm=[Security.Cryptography.SHA256]::Create()
 $inputFile=[IO.File]::OpenRead($path)
 try { return [BitConverter]::ToString($algorithm.ComputeHash($inputFile)).Replace('-','') }
 finally { $inputFile.Dispose();$algorithm.Dispose() }
}
function Save-Snapshot {
 [void][IO.Directory]::CreateDirectory($dir)
 $path="$dir\criccore-$(Get-Date -Format yyyyMMdd-HHmmss-fff).sql"
 $tmp="$root\client-$([guid]::NewGuid()).ini"
 if((Get-Content "$root\migration.env" -Raw).Trim() -notmatch '^MIGRATION_URL=mysql://migrator:([A-F0-9]{64})@127.0.0.1:33307/criccore$'){throw 'Unexpected settings.'}
 try {
  '[client]','user=migrator',"password=$($Matches[1])",'host=127.0.0.1','port=33307','protocol=tcp' | Set-Content $tmp -Encoding ascii
  & "$bin\mysqldump.exe" "--defaults-extra-file=$tmp" --single-transaction --no-tablespaces --hex-blob --set-gtid-purged=OFF "--result-file=$path.partial" criccore
  Assert-Result
  if(!(Select-String -LiteralPath "$path.partial" -SimpleMatch 'CREATE TABLE' -Quiet)){throw 'No tables.'}
  Move-Item -LiteralPath "$path.partial" -Destination $path
  Get-SnapshotDigest $path | Set-Content "$path.sha256" -Encoding ascii
  Write-Host "Saved $path"
  return $path
 } finally { if(Test-Path $tmp){Remove-Item -LiteralPath $tmp} }
}
function Restore-Snapshot([string]$source,[bool]$verifyOnly) {
 if(!$source){throw 'Specify a trusted snapshot.'}
 $source=(Resolve-Path -LiteralPath $source).Path
 if((Get-SnapshotDigest $source) -ne (Get-Content -LiteralPath "$source.sha256" -Raw).Trim()){throw 'Checksum mismatch.'}
 if(Test-Listening 33308){throw 'Recovery port in use.'}
 $box=Join-Path $root ("recovery-"+[guid]::NewGuid().ToString('N'))
 [void][IO.Directory]::CreateDirectory($box)
 $pw=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')
 "ALTER USER 'root'@'localhost' IDENTIFIED BY '$pw';","CREATE USER 'recovery'@'127.0.0.1' IDENTIFIED BY '$pw';","CREATE DATABASE criccore;","GRANT ALL ON criccore.* TO 'recovery'@'127.0.0.1';","GRANT SHUTDOWN ON *.* TO 'recovery'@'127.0.0.1';" | Set-Content "$box\init.sql" -Encoding ascii
 '[client]','user=recovery',"password=$pw",'host=127.0.0.1','port=33308','protocol=tcp' | Set-Content "$box\client.ini" -Encoding ascii
 & $server --no-defaults --initialize-insecure "--datadir=$box\data" "--log-error=$box\mysql.log"
 Assert-Result
 $opts=@('--no-defaults',"--datadir=""$box\data""","--log-error=""$box\mysql.log""","--init-file=""$box\init.sql""",'--port=33308','--bind-address=127.0.0.1','--skip-name-resolve','--mysqlx=OFF','--skip-log-bin')
 $proc=Start-Process -FilePath $server -ArgumentList $opts -WindowStyle Hidden -PassThru
 $client="--defaults-extra-file=$box\client.ini"
 for($i=0;$i -lt 60 -and !(Test-Listening 33308);$i++){Start-Sleep -Seconds 1;if($proc.HasExited){throw 'Recovery startup failed.'}}
 try {
  $restore=Start-Process -FilePath "$bin\mysql.exe" -ArgumentList @("""$client""",'--binary-mode','criccore') -RedirectStandardInput $source -WindowStyle Hidden -Wait -PassThru
  if($restore.ExitCode){throw 'Restore failed.'}
  & "$bin\mysql.exe" $client criccore -e 'SELECT COUNT(*) AS users FROM User; SELECT COUNT(*) AS fixtures FROM Fixture; SELECT COUNT(*) AS deliveries FROM Delivery;'
  Assert-Result
  & "$bin\mysqlcheck.exe" $client --silent criccore
  Assert-Result
 } finally {
  & "$bin\mysqladmin.exe" $client shutdown
  Assert-Result
  if(!$proc.WaitForExit(30000)){throw 'Recovery still running.'}
 }
 if($verifyOnly){
  $checked=(Resolve-Path -LiteralPath $box).Path
  if([IO.Path]::GetDirectoryName($checked) -ne $root -or [IO.Path]::GetFileName($checked) -notmatch '^recovery-[a-f0-9]{32}$'){throw 'Unexpected recovery path.'}
  Remove-Item -LiteralPath $checked -Recurse -Force
  Write-Host 'Restore verified in an isolated database.'
 } else {
  Remove-Item -LiteralPath "$box\init.sql"
  Write-Host "Recovered database stopped at $box\data. Live database unchanged."
 }
}
switch($Action){
 'backup' { [void](Save-Snapshot) }
 'restore' { Restore-Snapshot $File $false }
 'verify' { if(!$File){$File=Save-Snapshot};Restore-Snapshot $File $true }
 'status' { & "$bin\mysql.exe" $admin -e 'SELECT CURRENT_USER(),@@port';Assert-Result }
 'stop' { & "$bin\mysqladmin.exe" $admin shutdown;Assert-Result }
 'daily' {
  $today=Get-Date -Format yyyyMMdd
  if(!(Test-Path "$dir\criccore-$today-*.sql.sha256")){ [void](Save-Snapshot) }
  Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Name -match '^criccore-\d{8}-\d{6}-\d{3}\.sql(\.sha256)?$' -and $_.LastWriteTime -lt (Get-Date).AddDays(-7) } | ForEach-Object { Remove-Item -LiteralPath $_.FullName }
 }
 'schedule' {
  $task=New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -File ""$PSCommandPath"" daily"
  $trigger=New-ScheduledTaskTrigger -Daily -At '18:00'
  $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName 'CricCore local daily backup' -Action $task -Trigger $trigger -Settings $settings -User ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -RunLevel Limited
 }
 'repair' {
  $listener=Get-NetTCPConnection -State Listen -LocalPort 33307
  $mysqlId=$listener.OwningProcess
  $mysql=Get-CimInstance Win32_Process -Filter "ProcessId=$mysqlId"
  if($mysql.ExecutablePath -ne $server -or !$mysql.CommandLine.Contains("$root\data") -or $listener.LocalAddress -ne '127.0.0.1'){throw 'Refusing to restart a different instance.'}
  $monitor=Get-CimInstance Win32_Process -Filter "ProcessId=$($mysql.ParentProcessId)"
  if($monitor.ExecutablePath -ne $server -or !$monitor.CommandLine.Contains("$root\data")){throw 'Unexpected MySQL monitor.'}
  $evt=[Threading.EventWaitHandle]::OpenExisting("mysqld$($mysql.ParentProcessId)_shutdown")
  try { [void]$evt.Set() } finally { $evt.Dispose() }
  Wait-Process -Id $mysqlId -Timeout 45
  if(Test-Listening 33307){throw 'Server still active.'}
  & "$PSScriptRoot\start-db.ps1"
  & "$bin\mysql.exe" $admin -e 'SELECT CURRENT_USER(),@@port'
  Assert-Result
 }
}
