$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Get-CloudflaredPath {
  $candidates = @(
    "$env:ProgramFiles\cloudflared\cloudflared.exe",
    "$env:LOCALAPPDATA\cloudflared\cloudflared.exe",
    "$root\.run\cloudflared.exe"
  )
  foreach ($candidate in $candidates) {
    if (Test-Path $candidate) { return $candidate }
  }
  $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

New-Item -ItemType Directory -Force -Path "$root\.run" | Out-Null

$cloudflared = Get-CloudflaredPath
if (-not $cloudflared) {
  Write-Host "Baixando cloudflared..."
  $cloudflared = "$root\.run\cloudflared.exe"
  Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflared
}

Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

$log = "$root\.run\tunnel.log"
if (Test-Path $log) { Remove-Item $log -Force }

$process = Start-Process -FilePath $cloudflared -ArgumentList @("tunnel", "--url", "http://127.0.0.1:5173", "--no-autoupdate", "--protocol", "http2") -RedirectStandardError $log -RedirectStandardOutput "$root\.run\tunnel.out.log" -PassThru -WindowStyle Hidden
$process.Id | Set-Content "$root\.run\cloudflared.pid"

$publicUrl = $null
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 1
  $content = ""
  if (Test-Path $log) { $content += Get-Content $log -Raw }
  if (Test-Path "$root\.run\tunnel.out.log") { $content += Get-Content "$root\.run\tunnel.out.log" -Raw }
  if ($content -match "https://[a-zA-Z0-9.-]+\.trycloudflare\.com") {
    $publicUrl = $Matches[0]
    break
  }
}

if (-not $publicUrl) {
  throw "Nao foi possivel obter a URL publica do tunel. Veja .run\tunnel.log"
}

$hostName = ([Uri]$publicUrl).Host
$dnsReady = $false
for ($i = 0; $i -lt 20; $i++) {
  try {
    $doh = Invoke-RestMethod "https://cloudflare-dns.com/dns-query?name=$hostName&type=A" -Headers @{ Accept = "application/dns-json" }
    if ($doh.Status -eq 0) { $dnsReady = $true; break }
  } catch {}
  Start-Sleep -Seconds 2
}
if (-not $dnsReady) {
  Write-Host "Aviso: o DNS publico ainda nao resolveu $hostName. Tente novamente em alguns segundos."
}

$envFile = Join-Path $root ".env"
$lines = Get-Content $envFile
$updated = $false
$lines = $lines | ForEach-Object {
  if ($_ -match "^PUBLIC_APP_URL=") { $updated = $true; "PUBLIC_APP_URL=$publicUrl" }
  elseif ($_ -match "^FRONTEND_ORIGIN=") { "FRONTEND_ORIGIN=$publicUrl,http://localhost:5173" }
  elseif ($_ -match "^NODE_ENV=") { "NODE_ENV=production" }
  else { $_ }
}
if (-not $updated) { $lines += "PUBLIC_APP_URL=$publicUrl" }
[System.IO.File]::WriteAllLines($envFile, $lines)

docker compose -f docker-compose.yml -f docker-compose.public.yml up -d --build backend frontend
if ($LASTEXITCODE -ne 0) { throw "Falha ao atualizar backend/frontend com a URL publica" }

$publicUrl | Set-Content "$root\.run\public-url.txt"
Write-Host ""
Write-Host "URL publica: $publicUrl"
Write-Host "App:         $publicUrl"
Write-Host "Health:      $publicUrl/api/health"
