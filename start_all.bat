@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1

:: ==============================================================================
:: VERITAS v6 — Windows 11 Automated Provisioner & Local Dev Launcher
:: Mirrors start_all.sh for Windows 11 with Full Docker, Hybrid Hot-Reload,
:: and Native Windows Python + Node.js development modes.
::
:: Usage:
::   start_all.bat              -> Interactive menu
::   start_all.bat docker       -> Full Docker Compose stack (Postgres + API + UIs)
::   start_all.bat frontend     -> Docker Postgres+API + Native Next.js hot reload
::   start_all.bat dev          -> Docker Postgres + Native Python API & Next.js UIs
::   start_all.bat seed         -> Seed demo users (investigator1/supervisor1/auditor1/admin)
::   start_all.bat logs         -> Tail Docker Compose logs
::   start_all.bat status       -> Show container & port status
::   start_all.bat stop         -> Stop all Docker containers
:: ==============================================================================

title VERITAS v6 — Windows 11 Launcher
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
cd /d "%ROOT_DIR%"

:: Enable ANSI colors on Windows 10/11
for /F %%a in ('echo prompt $E ^| cmd') do set "ESC=%%a"
set "C_CYAN=%ESC%[36m"
set "C_GREEN=%ESC%[32m"
set "C_YELLOW=%ESC%[33m"
set "C_RED=%ESC%[31m"
set "C_BOLD=%ESC%[1m"
set "C_RESET=%ESC%[0m"

echo %C_CYAN%%C_BOLD%
echo ======================================================================
echo   VERITAS v6 WINDOWS 11 PROVISIONER ^& LOCAL DEV LAUNCHER
echo   Evidence you can trust. Investigation you can defend.
echo ======================================================================
echo %C_RESET%

set "MODE=%~1"
if /i "%MODE%"=="help" goto :show_help
if /i "%MODE%"=="-h" goto :show_help
if /i "%MODE%"=="--help" goto :show_help
if /i "%MODE%"=="stop" goto :do_stop
if /i "%MODE%"=="down" goto :do_stop
if /i "%MODE%"=="logs" goto :do_logs
if /i "%MODE%"=="status" goto :do_status
if /i "%MODE%"=="seed" goto :do_seed
if /i "%MODE%"=="docker" goto :mode_docker
if /i "%MODE%"=="frontend" goto :mode_hybrid
if /i "%MODE%"=="hybrid" goto :mode_hybrid
if /i "%MODE%"=="dev" goto :mode_native

if not "%MODE%"=="" (
    echo %C_RED%[ERROR] Unknown mode: %MODE%%C_RESET%
    goto :show_help
)

echo %C_BOLD%Select launch mode for Windows 11:%C_RESET%
echo   %C_GREEN%[1]%C_RESET% Full Docker Stack       ^(Postgres + Backend + Seal + Console in Docker^)
echo   %C_GREEN%[2]%C_RESET% Hybrid Local Dev        ^(Docker Postgres+Backend + Native Next.js Hot Reload^)
echo   %C_GREEN%[3]%C_RESET% Full Native Local Dev   ^(Docker Postgres + Native Python + Native Next.js^)
echo   %C_YELLOW%[4]%C_RESET% Seed Demo Users         ^(Create investigator1 / supervisor1 / auditor1 / admin^)
echo   %C_YELLOW%[5]%C_RESET% Stop All Services       ^(docker compose down^)
echo   %C_YELLOW%[6]%C_RESET% View Service Status     ^(Containers ^& listening ports^)
echo.
set /p "CHOICE=Enter choice [1-6, default=1]: "
if "%CHOICE%"=="" set "CHOICE=1"
if "%CHOICE%"=="1" goto :mode_docker
if "%CHOICE%"=="2" goto :mode_hybrid
if "%CHOICE%"=="3" goto :mode_native
if "%CHOICE%"=="4" goto :do_seed
if "%CHOICE%"=="5" goto :do_stop
if "%CHOICE%"=="6" goto :do_status
echo %C_RED%[ERROR] Invalid choice: %CHOICE%%C_RESET%
exit /b 1

:: ==============================================================================
:: MODE 1: FULL DOCKER STACK (Parity with start_all.sh)
:: ==============================================================================
:mode_docker
call :ensure_docker
if errorlevel 1 exit /b 1
call :ensure_env_files

echo %C_YELLOW%[3/4] Building and launching all Docker containers...%C_RESET%
docker compose up -d --build
if errorlevel 1 (
    echo %C_RED%[ERROR] docker compose up failed. Check .env values and Docker Desktop.%C_RESET%
    pause
    exit /b 1
)

call :wait_backend_health
call :print_summary "Docker Full Stack"
pause
exit /b 0

:: ==============================================================================
:: MODE 2: HYBRID LOCAL DEV (Docker Postgres+Backend + Native Next.js Hot Reload)
:: ==============================================================================
:mode_hybrid
call :ensure_docker
if errorlevel 1 exit /b 1
call :ensure_node
if errorlevel 1 exit /b 1
call :ensure_env_files

echo %C_YELLOW%[3/5] Starting Postgres + Backend containers...%C_RESET%
docker compose up -d --build postgres backend
if errorlevel 1 (
    echo %C_RED%[ERROR] Failed to start postgres/backend containers.%C_RESET%
    pause
    exit /b 1
)

call :wait_backend_health
call :ensure_frontend_deps
call :launch_frontends
call :print_summary "Hybrid Local Dev (Docker API + Hot-Reload Next.js)"
pause
exit /b 0

:: ==============================================================================
:: MODE 3: NATIVE WINDOWS 11 LOCAL DEV (Docker Postgres + Native Python + Next.js)
:: ==============================================================================
:mode_native
call :ensure_docker
if errorlevel 1 exit /b 1
call :ensure_node
if errorlevel 1 exit /b 1
call :ensure_env_files

call :find_windows_python
if errorlevel 1 (
    echo.
    echo %C_YELLOW%[INFO] No native Windows Python 3.11+ was detected ^(WindowsApps store alias does not count^).%C_RESET%
    echo You can either:
    echo   [A] Fall back automatically to Hybrid Mode ^(Docker Backend + Native Hot-Reload Frontends^)
    echo   [B] Install Python 3.11 via winget now
    echo.
    set /p "PY_FALLBACK=Switch to Hybrid Mode now? [Y/n]: "
    if /i "!PY_FALLBACK!"=="n" (
        echo Installing Python 3.11 via winget...
        winget install -e --id Python.Python.3.11 --accept-package-agreements --accept-source-agreements
        echo %C_YELLOW%Please open a NEW terminal window after installation completes and re-run start_all.bat dev.%C_RESET%
        pause
        exit /b 1
    )
    goto :mode_hybrid
)

echo %C_GREEN%✔ Found Windows Python: %WIN_PY%%C_RESET%

echo %C_YELLOW%[3/6] Starting Postgres container on 127.0.0.1:47800...%C_RESET%
docker compose up -d postgres
if errorlevel 1 (
    echo %C_RED%[ERROR] Failed to start postgres container.%C_RESET%
    pause
    exit /b 1
)

echo Waiting for Postgres to become ready...
set /a PG_TRIES=0
:wait_pg
set /a PG_TRIES+=1
docker exec veritas-postgres pg_isready -U acpia -d acpia >nul 2>&1
if not errorlevel 1 goto :pg_ready
if %PG_TRIES% geq 30 (
    echo %C_RED%[ERROR] Postgres did not become ready in time.%C_RESET%
    pause
    exit /b 1
)
timeout /t 2 /nobreak >nul
goto :wait_pg
:pg_ready
echo %C_GREEN%✔ Postgres is ready on 127.0.0.1:47800.%C_RESET%

:: Use backend\.venv-win so we never clash with an existing Linux/WSL backend\.venv
set "VENV_DIR=%ROOT_DIR%\backend\.venv-win"
if not exist "%VENV_DIR%\Scripts\python.exe" (
    echo %C_YELLOW%[4/6] Creating Windows Python virtualenv at backend\.venv-win...%C_RESET%
    %WIN_PY% -m venv "%VENV_DIR%"
    if errorlevel 1 (
        echo %C_RED%[ERROR] Failed to create Python virtualenv.%C_RESET%
        pause
        exit /b 1
    )
)

"%VENV_DIR%\Scripts\python.exe" -c "import fastapi, uvicorn, sqlalchemy, asyncpg, pgvector" >nul 2>&1
if errorlevel 1 (
    echo %C_YELLOW%Installing backend Python dependencies into backend\.venv-win...%C_RESET%
    "%VENV_DIR%\Scripts\python.exe" -m pip install --upgrade pip
    "%VENV_DIR%\Scripts\python.exe" -m pip install -e "%ROOT_DIR%\backend[dev]"
    if errorlevel 1 (
        echo %C_RED%[ERROR] pip install failed. If compiling failed, ensure Python 3.11-3.13 is used.%C_RESET%
        pause
        exit /b 1
    )
)
echo %C_GREEN%✔ Backend Python virtualenv ready.%C_RESET%

call :ensure_frontend_deps

echo %C_YELLOW%[5/6] Launching Backend (FastAPI --reload on :47802)...%C_RESET%
start "VERITAS Backend (47802)" cmd /k "chcp 65001 >nul & set PYTHONUTF8=1 & set PYTHONIOENCODING=utf-8 & cd /d "%ROOT_DIR%\backend" & "%VENV_DIR%\Scripts\python.exe" -m uvicorn app.main:app --reload --host 0.0.0.0 --port 47802"

call :wait_backend_health
call :launch_frontends
call :print_summary "Windows 11 Native Local Dev (All Hot Reload)"
pause
exit /b 0

:: ==============================================================================
:: SUBROUTINES
:: ==============================================================================

:ensure_docker
echo %C_YELLOW%[1/4] Checking Docker Desktop on Windows 11...%C_RESET%
docker --version >nul 2>&1
if errorlevel 1 (
    echo %C_YELLOW%Docker not found. Attempting install via winget...%C_RESET%
    winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements
    echo %C_YELLOW%Restart your terminal after Docker Desktop finishes installing.%C_RESET%
    pause
    exit /b 1
)

docker info >nul 2>&1
if not errorlevel 1 (
    echo %C_GREEN%✔ Docker Desktop daemon is running.%C_RESET%
    exit /b 0
)

echo %C_YELLOW%Docker Desktop is installed but not running. Starting Docker Desktop...%C_RESET%
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
    start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else if exist "%LocalAppData%\Docker\Docker Desktop.exe" (
    start "" "%LocalAppData%\Docker\Docker Desktop.exe"
) else (
    echo %C_RED%[ERROR] Could not locate Docker Desktop.exe. Please start Docker Desktop manually.%C_RESET%
    pause
    exit /b 1
)

set /a DK_TRIES=0
:wait_docker
set /a DK_TRIES+=1
docker info >nul 2>&1
if not errorlevel 1 (
    echo %C_GREEN%✔ Docker Desktop is now ready.%C_RESET%
    exit /b 0
)
if %DK_TRIES% geq 45 (
    echo %C_RED%[ERROR] Docker Desktop took too long to start. Wait for it to turn green and retry.%C_RESET%
    pause
    exit /b 1
)
timeout /t 2 /nobreak >nul
goto :wait_docker

:ensure_node
node --version >nul 2>&1
if errorlevel 1 (
    echo %C_RED%[ERROR] Node.js is required for local Next.js dev. Install via: winget install OpenJS.NodeJS.LTS%C_RESET%
    pause
    exit /b 1
)
where npm.cmd >nul 2>&1
if errorlevel 1 (
    echo %C_RED%[ERROR] npm.cmd not found in PATH.%C_RESET%
    pause
    exit /b 1
)
for /f "delims=" %%v in ('node --version') do set "NODE_VER=%%v"
echo %C_GREEN%✔ Node.js ready (%NODE_VER%).%C_RESET%
exit /b 0

:find_windows_python
set "WIN_PY="
where py >nul 2>&1
if not errorlevel 1 (
    py -3 -c "import sys; print(sys.executable)" >nul 2>&1
    if not errorlevel 1 (
        set "WIN_PY=py -3"
        exit /b 0
    )
)
for /f "delims=" %%p in ('where python 2^>nul') do (
    echo "%%p" | findstr /i "WindowsApps" >nul
    if errorlevel 1 (
        "%%p" --version >nul 2>&1
        if not errorlevel 1 (
            set WIN_PY="%%p"
            exit /b 0
        )
    )
)
exit /b 1

:ensure_env_files
echo %C_YELLOW%[2/4] Configuring Environment files...%C_RESET%
if not exist "%ROOT_DIR%\.env" (
    if exist "%ROOT_DIR%\.env.example" (
        copy "%ROOT_DIR%\.env.example" "%ROOT_DIR%\.env" >nul
        echo %C_GREEN%✔ Created .env from .env.example ^(review API keys before production^).%C_RESET%
    )
)
if not exist "%ROOT_DIR%\backend\.env" (
    if exist "%ROOT_DIR%\backend\.env.example" (
        copy "%ROOT_DIR%\backend\.env.example" "%ROOT_DIR%\backend\.env" >nul
        echo %C_GREEN%✔ Created backend\.env from backend\.env.example.%C_RESET%
    )
)
if not exist "%ROOT_DIR%\seal\.env.local" (
    if exist "%ROOT_DIR%\seal\.env.example" (
        copy "%ROOT_DIR%\seal\.env.example" "%ROOT_DIR%\seal\.env.local" >nul
        echo %C_GREEN%✔ Created seal\.env.local.%C_RESET%
    )
)
if not exist "%ROOT_DIR%\police-console\.env.local" (
    if exist "%ROOT_DIR%\police-console\.env.example" (
        copy "%ROOT_DIR%\police-console\.env.example" "%ROOT_DIR%\police-console\.env.local" >nul
        echo %C_GREEN%✔ Created police-console\.env.local.%C_RESET%
    )
)
echo %C_GREEN%✔ Environment configuration checked.%C_RESET%
exit /b 0

:ensure_frontend_deps
if not exist "%ROOT_DIR%\seal\node_modules" (
    echo %C_YELLOW%Installing seal npm packages...%C_RESET%
    pushd "%ROOT_DIR%\seal"
    call npm.cmd install
    popd
)
if not exist "%ROOT_DIR%\police-console\node_modules" (
    echo %C_YELLOW%Installing police-console npm packages...%C_RESET%
    pushd "%ROOT_DIR%\police-console"
    call npm.cmd install
    popd
)
exit /b 0

:launch_frontends
echo %C_YELLOW%Launching Next.js frontends in separate Windows terminals...%C_RESET%
start "VERITAS Seal Portal (48803)" cmd /k "chcp 65001 >nul & cd /d "%ROOT_DIR%\seal" & npm.cmd run dev -- -p 48803"
start "VERITAS Police Console (48804)" cmd /k "chcp 65001 >nul & cd /d "%ROOT_DIR%\police-console" & npm.cmd run dev -- -p 48804"
exit /b 0

:wait_backend_health
echo %C_YELLOW%Waiting for Backend API healthcheck at http://localhost:47802/health ...%C_RESET%
set /a API_TRIES=0
:wait_api_loop
set /a API_TRIES+=1
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://localhost:47802/health'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
    echo %C_GREEN%✔ Backend API is healthy at http://localhost:47802/health.%C_RESET%
    exit /b 0
)
if %API_TRIES% geq 45 (
    echo %C_YELLOW%[WARNING] Backend healthcheck timed out after 90s. Check backend logs or window.%C_RESET%
    exit /b 0
)
timeout /t 2 /nobreak >nul
goto :wait_api_loop

:print_summary
set "LAUNCH_LABEL=%~1"
echo.
echo %C_GREEN%%C_BOLD%======================================================================
echo   ✔ VERITAS WINDOWS 11 SETUP ^& LAUNCH COMPLETE ^(%LAUNCH_LABEL%^)
echo ======================================================================%C_RESET%
echo.
echo %C_CYAN%%C_BOLD%Local Development Endpoints:%C_RESET%
echo   • Police Console UI : %C_GREEN%http://localhost:48804%C_RESET%
echo   • Seal Citizen App  : %C_GREEN%http://localhost:48803%C_RESET%
echo   • Backend REST API  : %C_GREEN%http://localhost:47802%C_RESET%
echo   • OpenAPI Docs      : %C_GREEN%http://localhost:47802/docs%C_RESET%
echo   • Postgres DB       : %C_GREEN%127.0.0.1:47800%C_RESET%  ^(db: acpia, user: acpia^)
echo.
echo %C_CYAN%%C_BOLD%Demo Credentials ^(Password: password123^):%C_RESET%
echo   • Investigator : %C_YELLOW%investigator1%C_RESET%
echo   • Supervisor   : %C_YELLOW%supervisor1%C_RESET%
echo   • Auditor      : %C_YELLOW%auditor1%C_RESET%
echo   • Admin        : %C_YELLOW%admin%C_RESET%
echo.
echo %C_CYAN%Useful commands:%C_RESET%
echo   • Seed demo users : %C_YELLOW%start_all.bat seed%C_RESET%
echo   • View logs       : %C_YELLOW%start_all.bat logs%C_RESET%
echo   • Stop containers : %C_YELLOW%start_all.bat stop%C_RESET%  ^(or double-click stop_all.bat^)
echo.
exit /b 0

:do_seed
echo %C_YELLOW%Seeding demo users...%C_RESET%
docker ps --format "{{.Names}}" 2>nul | findstr /i "veritas-backend" >nul
if not errorlevel 1 (
    docker exec veritas-backend python scripts/seed.py
) else if exist "%ROOT_DIR%\backend\.venv-win\Scripts\python.exe" (
    pushd "%ROOT_DIR%\backend"
    "%ROOT_DIR%\backend\.venv-win\Scripts\python.exe" scripts\seed.py
    popd
) else (
    echo %C_RED%[ERROR] Neither veritas-backend container nor backend\.venv-win is available.%C_RESET%
    pause
    exit /b 1
)
echo %C_GREEN%✔ Seed complete.%C_RESET%
pause
exit /b 0

:do_logs
docker compose logs -f
exit /b 0

:do_status
echo %C_CYAN%--- Docker Containers ---%C_RESET%
docker compose ps
echo.
echo %C_CYAN%--- Listening Ports ^(47800-48804^) ---%C_RESET%
netstat -ano | findstr /R ":4880[0-4] "
pause
exit /b 0

:do_stop
echo %C_YELLOW%Stopping all VERITAS Docker services...%C_RESET%
docker compose down
echo %C_GREEN%✔ Docker containers stopped. Close any open Next.js/Uvicorn dev windows manually if running.%C_RESET%
pause
exit /b 0

:show_help
echo Usage: start_all.bat [mode]
echo.
echo Modes:
echo   docker     Full Docker Compose stack ^(matches start_all.sh^)
echo   frontend   Docker Postgres+Backend + Native Windows Next.js hot reload
echo   dev        Docker Postgres + Native Windows Python backend + Next.js hot reload
echo   seed       Run database demo-user seeder
echo   logs       Tail Docker Compose logs
echo   status     Show container and port status
echo   stop       Stop all Docker Compose containers
echo.
exit /b 0
