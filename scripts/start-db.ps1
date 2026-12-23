$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$server = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe'
$root = Join-Path $PWD '.local-mysql'
$data = Join-Path $root 'data'
$setup = Join-Path $root 'bootstrap.sql'
$log = Join-Path $root 'mysql.log'
function New-DatabaseSecret {
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return [BitConverter]::ToString($bytes).Replace('-', '')
}
if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 33307) {
  throw 'Port 33307 is already in use. Check whether CricCore is already running.'
}
if (!(Test-Path $root)) {
  if (Test-Path .env.local) { throw 'Refusing to overwrite .env.local' }
  New-Item -ItemType Directory -Path $root | Out-Null
  $admin = New-DatabaseSecret
  $app = New-DatabaseSecret
  $migration = New-DatabaseSecret
  @"
ALTER USER 'root'@'localhost' IDENTIFIED BY '$admin';
CREATE DATABASE criccore CHARACTER SET utf8mb4;
CREATE USER 'scorer'@'127.0.0.1' IDENTIFIED BY '$app';
GRANT SELECT, INSERT, UPDATE, DELETE ON criccore.* TO 'scorer'@'127.0.0.1';
CREATE USER 'migrator'@'127.0.0.1' IDENTIFIED BY '$migration';
GRANT ALL ON criccore.* TO 'migrator'@'127.0.0.1';
"@ | Set-Content $setup -Encoding ascii
  "DATABASE_URL=mysql://scorer:$app@127.0.0.1:33307/criccore" | Set-Content .env.local -Encoding ascii
  "AUTH_CODE_SECRET=$(New-DatabaseSecret)",'APP_URL=http://localhost:3000','RESEND_API_KEY=','RESEND_FROM=','GOOGLE_CLIENT_ID=','GOOGLE_CLIENT_SECRET=' | Add-Content .env.local -Encoding ascii
  "MIGRATION_URL=mysql://migrator:$migration@127.0.0.1:33307/criccore" | Set-Content "$root\migration.env" -Encoding ascii
  "[client]","user=root","password=$admin","host=127.0.0.1","port=33307","protocol=tcp" | Set-Content "$root\admin.ini" -Encoding ascii
  & $server --no-defaults --initialize-insecure "--datadir=$data" "--log-error=$log"
  if ($LASTEXITCODE) { throw 'MySQL initialization failed. Check .local-mysql/mysql.log' }
}
$options = @('--no-defaults', "--datadir=""$data""", "--log-error=""$log""", '--port=33307', '--bind-address=127.0.0.1', '--mysqlx=OFF','--skip-log-bin','--skip-name-resolve')
$marker=Join-Path $root 'tcp-admin-ready'
if (!(Test-Path $marker)) {
  $line=Get-Content "$root\admin.ini" | Where-Object { $_ -match '^password=' }
  if($line -notmatch '^password=([A-F0-9]{64})$'){throw 'Invalid local admin credentials.'}
  $secret=$Matches[1]
  "CREATE USER IF NOT EXISTS 'root'@'127.0.0.1' IDENTIFIED BY '$secret';",
  "GRANT ALL ON criccore.* TO 'root'@'127.0.0.1';",
  "GRANT SHUTDOWN ON *.* TO 'root'@'127.0.0.1';" | Add-Content $setup -Encoding ascii
}
if (Test-Path $setup) { $options += "--init-file=""$setup""" }
$process = Start-Process -FilePath $server -ArgumentList $options -WindowStyle Hidden -PassThru
for ($i=0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 1
  if ($process.HasExited) { throw 'Server stopped. Check .local-mysql/mysql.log' }
  if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 33307) {
    if (Test-Path $setup) { Remove-Item -LiteralPath $setup }
    & (Join-Path (Split-Path $server) 'mysql.exe') "--defaults-extra-file=$root\admin.ini" -e 'SELECT 1' | Out-Null
    if($LASTEXITCODE){throw 'MySQL started but admin verification failed.'}
    'ready' | Set-Content $marker
    Write-Output 'CricCore MySQL listening on localhost port 33307'
    if (Test-Path "$data\criccore\user.ibd") { & "$PSScriptRoot\database.ps1" daily }
    return
  }
}
throw 'Server startup timed out.'
