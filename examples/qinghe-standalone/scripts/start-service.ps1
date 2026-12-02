$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$serverDir = Join-Path $root 'server'
$pidFile = Join-Path $serverDir 'service.pid'
$logFile = Join-Path $serverDir 'service.log'
$errorFile = Join-Path $serverDir 'service-error.log'
$healthUrl = 'http://127.0.0.1:3000/health'

function Get-HealthResult {
  $body = & curl.exe --silent --max-time 2 $healthUrl 2>$null
  if ($LASTEXITCODE -eq 0) {
    $response = $body | ConvertFrom-Json -ErrorAction SilentlyContinue
    if ($response -and $response.name -eq '青禾志愿') { return $response }
  }
  return $null
}

$health = Get-HealthResult
if ($health -and $health.ok) {
  $listenerLine = netstat -ano -p tcp | Where-Object { $_ -like '*:3000*LISTENING*' } | Select-Object -First 1
  if ($listenerLine) { $parts = ([string]$listenerLine).Trim() -split '\s+'; $parts[-1] | Set-Content -Path $pidFile -Encoding ascii }
  Write-Host '青禾志愿服务已经运行。'
  Write-Host "健康检查：$healthUrl"
  exit 0
}

$listenerLine = netstat -ano -p tcp | Where-Object { $_ -like '*:3000*LISTENING*' } | Select-Object -First 1
if ($listenerLine) {
  Write-Error '3000 端口已被其他程序占用，青禾志愿服务未能启动。'
  exit 1
}

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) {
  Write-Error '未找到 Node.js，请先安装 Node.js 22.13 或更高版本。'
  exit 1
}

$serviceProcess = Start-Process -FilePath $nodeCommand.Source -ArgumentList 'server/index.js' -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $logFile -RedirectStandardError $errorFile -PassThru
$serviceProcess.Id | Set-Content -Path $pidFile -Encoding ascii
Start-Sleep -Seconds 2

$health = Get-HealthResult
if ($health -and $health.ok) {
  Write-Host '青禾志愿服务已启动，可以回到微信开发者工具重新连接。'
  Write-Host "健康检查：$healthUrl"
  exit 0
}

Write-Error "后端未能启动，请查看日志：$logFile 和 $errorFile"
exit 1
