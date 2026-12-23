$ErrorActionPreference='Stop'
$service=Get-Service -Name CricCorePostgres17
$bin='C:\Program Files\PostgreSQL\17\bin'
if($service.Status -eq 'Stopped'){
  Start-Service -Name CricCorePostgres17
}
$service.WaitForStatus('Running',[TimeSpan]::FromSeconds(45))
for($i=0;$i -lt 30;$i++){
  & "$bin\pg_isready.exe" -q -h 127.0.0.1 -p 55432 -d criccore -U criccore_app -t 1
  if($LASTEXITCODE -eq 0){break}
  Start-Sleep -Seconds 1
}
if($LASTEXITCODE -ne 0){throw 'CricCore PostgreSQL did not start on port 55432.'}
$file=Join-Path $env:LOCALAPPDATA 'CricCore\postgres17\local.env'
$line=Get-Content -LiteralPath $file | Where-Object { $_ -like 'POSTGRES_URL=*' }
if($line -cnotmatch '^POSTGRES_URL=postgresql://criccore_app:([a-f0-9]{64})@127\.0\.0\.1:55432/criccore$'){
  throw 'Invalid local PostgreSQL settings.'
}
try {
  $env:PGPASSWORD=$Matches[1]
  $ok=& "$bin\psql.exe" -X -w -h 127.0.0.1 -p 55432 -d criccore -U criccore_app -Atc 'SELECT 1'
  if($LASTEXITCODE -ne 0 -or $ok -ne '1'){throw 'Local PostgreSQL login check failed.'}
} finally {Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue}
Write-Host 'CricCore PostgreSQL ready on 127.0.0.1:55432'
