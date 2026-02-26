#!/bin/bash
# ─────────────────────────────────────────────
#  HydraNet Quick Start
#  Starts both backend and frontend
# ─────────────────────────────────────────────

set -e

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║        HYDRANET v3.0 — STARTUP           ║"
echo "║  AI-Powered Dam & Flood Management       ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# Check Python
if command -v python3 &>/dev/null; then
  PYTHON_CMD="python3"
elif command -v python &>/dev/null; then
  PYTHON_CMD="python"
elif command -v py &>/dev/null; then
  PYTHON_CMD="py"
else
  echo "❌ Python not found. Please install Python 3.9+"
  exit 1
fi

# Check Node
if ! command -v node &>/dev/null && ! command -v node.exe &>/dev/null; then
  echo "❌ Node.js not found. Please install Node.js 18+"
  exit 1
fi

echo "📦 Installing backend dependencies..."
cd backend
$PYTHON_CMD -m pip install -r requirements.txt -q
echo "✅ Backend dependencies ready"

echo ""
echo "🧠 Training LSTM models (if needed, 30 epochs)..."
$PYTHON_CMD models/train.py --all --epochs 30 --skip-if-exists
echo "✅ Models ready"

echo ""
echo "🚀 Starting backend (port 8000)..."
$PYTHON_CMD -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

sleep 2

echo ""
echo "📦 Installing frontend dependencies..."
cd ../frontend
npm install -q
echo "✅ Frontend dependencies ready"

echo ""
echo "🎨 Starting frontend (port 3000)..."
npm run dev &
FRONTEND_PID=$!

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║  ✅ HydraNet is running!                 ║"
echo "║                                          ║"
echo "║  Dashboard: http://localhost:3000        ║"
echo "║  API Docs:  http://localhost:8000/docs   ║"
echo "║  WebSocket: ws://localhost:8000/ws       ║"
echo "║                                          ║"
echo "║  Press Ctrl+C to stop all services       ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# Cleanup on exit
trap "echo ''; echo 'Stopping HydraNet...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" INT TERM

wait
