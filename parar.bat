@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo ========================================
echo  Jam Presencial - parando aplicacoes
echo ========================================
echo.

echo Encerrando tunel publico, se existir...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue"
if exist ".run\cloudflared.pid" del /f /q ".run\cloudflared.pid" >nul 2>&1

where docker >nul 2>&1
if %ERRORLEVEL%==0 (
  echo Encerrando containers do Docker Compose...
  docker compose -f docker-compose.yml -f docker-compose.public.yml down --remove-orphans
) else (
  echo Docker nao encontrado. Seguindo para liberar portas locais.
)

echo.
echo Encerrando processos Node/Vite remanescentes do projeto...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$roots = @('%CD%\backend','%CD%\frontend');" ^
  "Get-CimInstance Win32_Process | Where-Object {" ^
  "  $_.Name -match 'node|tsx|vite' -and $_.CommandLine -and (" ^
  "    $_.CommandLine -like ('*' + $roots[0] + '*') -or $_.CommandLine -like ('*' + $roots[1] + '*')" ^
  "  )" ^
  "} | ForEach-Object { Write-Host ('Encerrando PID ' + $_.ProcessId); Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

if exist ".run\backend.pid" del /f /q ".run\backend.pid" >nul 2>&1
if exist ".run\frontend.pid" del /f /q ".run\frontend.pid" >nul 2>&1

echo.
echo Liberando portas 4000, 5173, 5432 e 6379...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\free-ports.ps1"

echo.
echo Verificando portas...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ports = 4000,5173,5432,6379;" ^
  "foreach ($port in $ports) {" ^
  "  $busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue;" ^
  "  if ($busy) { Write-Host ('Porta ' + $port + ' ainda ocupada') } else { Write-Host ('Porta ' + $port + ' livre') }" ^
  "}"

echo.
echo Aplicacoes paradas e portas liberadas.
echo.
endlocal
