$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $root 'miniprogram\config.js'
$pidFile = Join-Path $root 'server\service.pid'

$ipCandidates = [System.Collections.Generic.List[object]]::new()
foreach ($adapter in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
  if ($adapter.OperationalStatus -ne [System.Net.NetworkInformation.OperationalStatus]::Up) { continue }
  $properties = $adapter.GetIPProperties()
  $gateways = @($properties.GatewayAddresses | Where-Object {
    $_.Address.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
    $_.Address.ToString() -ne '0.0.0.0'
  })
  if ($gateways.Count -eq 0) { continue }

  foreach ($unicast in $properties.UnicastAddresses) {
    $address = $unicast.Address
    if ($address.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { continue }
    if ($address.IsLoopback -or $address.ToString().StartsWith('169.254.')) { continue }
    $priority = if ($adapter.NetworkInterfaceType -eq [System.Net.NetworkInformation.NetworkInterfaceType]::Wireless80211) { 0 } else { 1 }
    $ipCandidates.Add([pscustomobject]@{ Address = $address.ToString(); Priority = $priority; Adapter = $adapter.Name })
  }
}

$selectedIp = $ipCandidates | Sort-Object Priority | Select-Object -First 1
if (-not $selectedIp) {
  Write-Error '没有检测到已连接网络的局域网 IPv4 地址。请先让电脑连接 Wi-Fi 或网线。'
  exit 1
}

$config = @"
// 微信开发者工具模拟器使用本机地址；start-lan.bat 会更新真机调试的局域网地址。
const lanBaseURL = 'http://$($selectedIp.Address):3000';
let platform = 'devtools';
try {
  if (typeof wx !== 'undefined' && wx.getSystemInfoSync) {
    platform = wx.getSystemInfoSync().platform || 'devtools';
  }
} catch (_) {}

module.exports = {
  baseURL: platform === 'devtools' ? 'http://127.0.0.1:3000' : lanBaseURL
};
"@
[System.IO.File]::WriteAllText($configPath, $config, [System.Text.UTF8Encoding]::new($false))

if (Test-Path $pidFile) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'stop-service.ps1')
}

$existingListener = netstat -ano -p tcp | Where-Object {
  $columns = ([string]$_).Trim() -split '\s+'
  $columns.Count -ge 5 -and $columns[1] -like '*:3000' -and $columns[3] -eq 'LISTENING'
} | Select-Object -First 1
if ($existingListener) {
  $columns = ([string]$existingListener).Trim() -split '\s+'
  $healthBody = & curl.exe --silent --max-time 2 "http://127.0.0.1:3000/health" 2>$null
  $health = if ($LASTEXITCODE -eq 0) { $healthBody | ConvertFrom-Json -ErrorAction SilentlyContinue } else { $null }
  if ($health -and $health.ok -and $health.name -eq '青禾志愿') {
    if ($columns[1] -eq '0.0.0.0:3000' -or $columns[1] -eq "$($selectedIp.Address):3000") {
      Write-Host '青禾志愿服务已在局域网模式运行，不需要再次启动。'
      Write-Host "手机健康检查地址：http://$($selectedIp.Address):3000/health"
      Write-Host '请保持原来的服务窗口打开；在微信开发者工具重新编译并扫码即可。'
      exit 0
    }
    Write-Error '检测到青禾服务仅监听本机，手机无法连接。请关闭原来的服务窗口（Ctrl+C），再重新运行本脚本。'
    exit 1
  }
  Write-Error '3000 端口仍被占用。请关闭已经打开的 start.bat / start-lan.bat 服务窗口后，再重新运行。'
  exit 1
}

$env:HOST = '0.0.0.0'
$env:PORT = '3000'
Write-Host "局域网调试服务将监听所有网卡。"
Write-Host "检测到电脑 IP：$($selectedIp.Address)（$($selectedIp.Adapter)）"
Write-Host "小程序 API 地址已更新：$($selectedIp.Address):3000"
Write-Host "请让手机与电脑连接同一 Wi-Fi，并先用手机浏览器打开 http://$($selectedIp.Address):3000/health。"
Write-Host '保持此窗口打开；结束调试时按 Ctrl+C。'
Write-Host ''

Set-Location $root
& node server/index.js
