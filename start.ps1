# HumCheck Detached Server Launcher (Backend FastAPI + Frontend Vite/Node)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir = Join-Path $Root ".logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

# Stop any existing processes on ports 8000 and 5173
foreach ($port in @(8000, 5173)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$UvicornExe = Join-Path $BackendDir ".venv\Scripts\uvicorn.exe"
$ViteJs = Join-Path $FrontendDir "node_modules\vite\bin\vite.js"

# Launch FastAPI backend detached
Start-Process -FilePath $UvicornExe `
    -ArgumentList "main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $BackendDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $LogDir "backend.out.log") `
    -RedirectStandardError (Join-Path $LogDir "backend.err.log")

# Launch Node/Vite frontend detached (stays active independently)
Start-Process -FilePath "node.exe" `
    -ArgumentList $ViteJs, "--host", "127.0.0.1", "--port", "5173" `
    -WorkingDirectory $FrontendDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $LogDir "frontend.out.log") `
    -RedirectStandardError (Join-Path $LogDir "frontend.err.log")

Start-Sleep -Seconds 2

$health = Invoke-RestMethod http://127.0.0.1:8000/api/health
$front = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173/

Write-Host "HumCheck Backend : http://127.0.0.1:8000 (status=$($health.status))"
Write-Host "HumCheck Frontend: http://127.0.0.1:5173 (HTTP $($front.StatusCode))"
