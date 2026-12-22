@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo ========================================
echo  Jam Presencial - build e inicializacao
echo ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado no PATH.
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo npm nao encontrado no PATH.
  exit /b 1
)

where docker >nul 2>&1
if errorlevel 1 (
  echo Docker nao encontrado no PATH.
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    echo Arquivo .env nao encontrado. Copiando .env.example...
    copy /y ".env.example" ".env" >nul
  ) else (
    echo Arquivo .env nao encontrado.
    exit /b 1
  )
)

echo Garantindo que o Docker esteja em execucao...
docker info >nul 2>&1
if errorlevel 1 (
  if exist "C:\Program Files\Docker\Docker\Docker Desktop.exe" (
    echo Iniciando Docker Desktop...
    start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  )
  set /a tries=0
  :wait_docker
  set /a tries+=1
  docker info >nul 2>&1
  if not errorlevel 1 goto docker_ready
  if !tries! GEQ 40 (
    echo Docker nao ficou disponivel a tempo.
    exit /b 1
  )
  ping -n 4 127.0.0.1 >nul
  goto wait_docker
)
:docker_ready
echo Docker pronto.

echo.
echo Parando instancias anteriores e liberando portas...
call "%~dp0parar.bat"
if errorlevel 1 (
  echo Falha ao parar a aplicacao anterior.
  exit /b 1
)

echo.
echo Instalando dependencias do backend...
pushd backend
call npm install
if errorlevel 1 (
  echo Falha no npm install do backend.
  popd
  exit /b 1
)

echo Build do backend...
call npm run build
if errorlevel 1 (
  echo Falha no build do backend.
  popd
  exit /b 1
)
popd

echo.
echo Instalando dependencias do frontend...
pushd frontend
call npm install
if errorlevel 1 (
  echo Falha no npm install do frontend.
  popd
  exit /b 1
)

echo Build do frontend...
call npm run build
if errorlevel 1 (
  echo Falha no build do frontend.
  popd
  exit /b 1
)
popd

echo.
echo Build e inicializacao dos containers...
docker compose up --build -d
if errorlevel 1 (
  echo Falha ao iniciar o Docker Compose.
  exit /b 1
)

echo.
echo Aguardando health check da API...
set /a healthTries=0
:wait_health
set /a healthTries+=1
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "try { $r = Invoke-WebRequest -Uri 'http://localhost:4000/api/health' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto health_ready
if !healthTries! GEQ 40 (
  echo A API nao respondeu a tempo. Verifique: docker compose logs
  exit /b 1
)
ping -n 4 127.0.0.1 >nul
goto wait_health

:health_ready
echo.
echo ========================================
echo  Aplicacao iniciada
echo ========================================
echo  App:     http://localhost:5173
echo  API:     http://localhost:4000/api/health
echo  Swagger: http://localhost:4000/api/docs
echo  Para encerrar: parar.bat
echo ========================================
echo.

start "" "http://localhost:5173"
endlocal
exit /b 0
