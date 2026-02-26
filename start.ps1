# HydraNet Quick Start for Windows (PowerShell)
# ─────────────────────────────────────────────
#  HydraNet v3.0 — STARTUP
#  AI-Powered Dam & Flood Management
# ─────────────────────────────────────────────

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "╔══════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║        HYDRANET v3.0 — STARTUP           ║" -ForegroundColor Cyan
Write-Host "║  AI-Powered Dam & Flood Management       ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# Check Python
$pythonCmd = "python"
try {
    python --version | Out-Null
} catch {
    try {
        py --version | Out-Null
        $pythonCmd = "py"
    } catch {
        try {
            python3 --version | Out-Null
            $pythonCmd = "python3"
        } catch {
            Write-Host "❌ Python not found. Please install Python 3.9+" -ForegroundColor Red
            exit 1
        }
    }
}

# Check Node
try {
    node --version | Out-Null
} catch {
    Write-Host "❌ Node.js not found. Please install Node.js 18+" -ForegroundColor Red
    exit 1
}

Write-Host "📦 Installing backend dependencies..." -ForegroundColor Yellow
Set-Location backend
& $pythonCmd -m pip install -r requirements.txt -q
Write-Host "✅ Backend dependencies ready" -ForegroundColor Green

Write-Host ""
Write-Host "🧠 Training LSTM models (if needed, 30 epochs)..." -ForegroundColor Yellow
& $pythonCmd models/train.py --all --epochs 30 --skip-if-exists
Write-Host "✅ Models ready" -ForegroundColor Green

Write-Host ""
Write-Host "🚀 Starting backend (port 8000)..." -ForegroundColor Yellow
$backendProcess = Start-Process $pythonCmd -ArgumentList "-m uvicorn main:app --host 0.0.0.0 --port 8000 --reload" -PassThru -NoNewWindow

Start-Sleep -Seconds 2

Write-Host ""
Write-Host "📦 Installing frontend dependencies..." -ForegroundColor Yellow
Set-Location ../frontend
npm install -q
Write-Host "✅ Frontend dependencies ready" -ForegroundColor Green

Write-Host ""
Write-Host "🎨 Starting frontend (port 3000)..." -ForegroundColor Yellow
$frontendProcess = Start-Process npm -ArgumentList "run dev" -PassThru -NoNewWindow

Write-Host ""
Write-Host "╔══════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║  ✅ HydraNet is running!                 ║" -ForegroundColor Green
Write-Host "║                                          ║" -ForegroundColor Green
Write-Host "║  Dashboard: http://localhost:3000        ║" -ForegroundColor Green
Write-Host "║  API Docs:  http://localhost:8000/docs   ║" -ForegroundColor Green
Write-Host "║  WebSocket: ws://localhost:8000/ws       ║" -ForegroundColor Green
Write-Host "║                                          ║" -ForegroundColor Green
Write-Host "║  Press Ctrl+C to stop all services       ║" -ForegroundColor Green
Write-Host "╚══════════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""

# Cleanup on exit
try {
    while ($true) {
        Start-Sleep -Seconds 1
    }
} finally {
    Write-Host ""
    Write-Host "Stopping HydraNet..." -ForegroundColor Yellow
    Stop-Process -Id $backendProcess.Id -ErrorAction SilentlyContinue
    Stop-Process -Id $frontendProcess.Id -ErrorAction SilentlyContinue
    exit 0
}
