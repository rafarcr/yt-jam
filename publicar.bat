@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo ========================================
echo  Jam Presencial - publicacao compartilhada
echo ========================================
echo.

where docker >nul 2>&1
if errorlevel 1 (
  echo Docker nao encontrado no PATH.
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker nao esta em execucao.
  exit /b 1
)

if not exist ".env" (
  echo Arquivo .env nao encontrado.
  exit /b 1
)

echo Build local do backend...
pushd backend
call npm install
if errorlevel 1 goto :fail
call npm run build
if errorlevel 1 goto :fail
popd

echo Build local do frontend...
pushd frontend
call npm install
if errorlevel 1 goto :fail
call npm run build
if errorlevel 1 goto :fail
popd

echo.
echo Subindo stack publico...
docker compose -f docker-compose.yml -f docker-compose.public.yml up --build -d
if errorlevel 1 goto :fail

echo Aguardando health check local...
set /a tries=0
:wait_health
set /a tries+=1
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:5173/api/health' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto :health_ok
if !tries! GEQ 40 (
  echo A aplicacao nao respondeu a tempo.
  exit /b 1
)
ping -n 4 127.0.0.1 >nul
goto wait_health

:health_ok
echo Abrindo tunel HTTPS publico...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-public.ps1"
if errorlevel 1 goto :fail

echo.
echo ========================================
echo  Servico publicado
echo ========================================
type ".run\public-url.txt"
echo.
echo Compartilhe essa URL. QR Code e convites passam a usar o endereco publico.
echo Para encerrar: parar.bat
echo ========================================
echo.
endlocal
exit /b 0

:fail
echo Falha na publicacao.
exit /b 1
