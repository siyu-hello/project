$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$serverDir = Join-Path $root 'server'
$pidFile = Join-Path $serverDir 'service.pid'

if (-not (Test-Path $pidFile)) {
  Write-Host '没有找到由 start-service.bat 启动的后台服务。'
  exit 0
}

$servicePid = [int](Get-Content -Path $pidFile -Raw)
$process = Get-Process -Id $servicePid -ErrorAction SilentlyContinue
if ($process) {
  $netstatLine = netstat -ano -p tcp | Where-Object {
    $columns = ([string]$_).Trim() -split '\s+'
    $columns.Count -ge 5 -and $columns[1] -like '*:3000' -and $columns[-1] -eq [string]$servicePid
  }
  if ($netstatLine) {
    Stop-Process -Id $servicePid -Force
    Write-Host '青禾志愿服务已停止。'
  } else {
    Write-Host '记录的进程当前没有监听 3000 端口，未停止其他程序。'
  }
} else {
  Write-Host '后台服务进程已经退出。'
}

Remove-Item -LiteralPath $pidFile -Force
