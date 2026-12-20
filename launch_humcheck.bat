@echo off
setlocal
title HumCheck Server (http://127.0.0.1:8000)
cd /d "%~dp0"

:: 1. If HumCheck is already running on port 8000, just open the browser immediately
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/health -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel%==0 (
    echo HumCheck is already running. Opening browser...
    start "" "http://127.0.0.1:8000"
    exit /b 0
)

:: 2. Bootstrap Python venv automatically on first run if missing
if not exist "backend\.venv\Scripts\uvicorn.exe" (
    echo First-time setup: creating Python environment and installing packages...
    python -m venv backend\.venv
    backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
)

:: 3. Start a background watcher that waits for /api/health == 200 before opening the browser
start "" /b powershell -NoProfile -Command "for ($i=0; $i -lt 45; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/health -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Process 'http://127.0.0.1:8000'; break } } catch {} ; Start-Sleep -Milliseconds 500 }"

:: 4. Run unified FastAPI server (serves both API and compiled React UI)
echo Starting HumCheck on http://127.0.0.1:8000 ...
echo Keep this window open while using HumCheck. Close it to stop the server.
cd /d "%~dp0backend"
".venv\Scripts\uvicorn.exe" main:app --host 127.0.0.1 --port 8000
pause
