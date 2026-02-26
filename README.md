# 🌊 HydraNet — AI-Powered Dam & Flood Management System

> **Hackathon Project** · Full-stack AI system for real-time dam monitoring,  
> LSTM-based flood forecasting, and autonomous water transfer management.

---

## 🏗️ Project Structure

```
hydranet/
├── backend/
│   ├── main.py              ← FastAPI server + WebSocket
│   ├── agent.py             ← Autonomous AI Agent (dam manager)
│   ├── state_store.py       ← In-memory state + simulation engine
│   ├── requirements.txt
│   └── models/
│       ├── lstm_model.py    ← LSTM + Attention architecture (PyTorch)
│       └── train.py         ← Training script + data generator
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx          ← Main shell + routing
│   │   ├── hooks/
│   │   │   └── useHydraWS.js ← WebSocket hook
│   │   ├── components/
│   │   │   ├── DamCard.jsx   ← Animated SVG dam visualization
│   │   │   ├── NetworkMap.jsx← SVG topology map with canal flows
│   │   │   ├── AgentLog.jsx  ← Decision log renderer
│   │   │   └── ChartTip.jsx  ← Chart tooltip + section labels
│   │   ├── pages/
│   │   │   ├── AgentPage.jsx      ← AI Agent command center
│   │   │   ├── DashboardPage.jsx  ← Dam detail dashboard
│   │   │   └── OtherPages.jsx     ← Network, Forecast, Sensors, Model
│   │   └── index.css        ← Global styles + design tokens
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── docker-compose.yml
├── start.sh
└── README.md
```

---

## 🚀 Quick Start

### Option A: With Docker (recommended)
```bash
docker-compose up --build
# Frontend: http://localhost:3000
# Backend:  http://localhost:8000
```

### Option B: Quick Start Scripts
**Windows (PowerShell):**
```powershell
.\start.ps1
```

**Linux/macOS:**
```bash
chmod +x start.sh
./start.sh
```

### Option C: Manual Manual Setup
**Backend:**
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev        # → http://localhost:3000
```

**Train LSTM models (optional, takes ~10min):**
```bash
cd backend
python models/train.py --all --epochs 120 --skip-if-exists
# or single dam:
python models/train.py --dam_id D1 --epochs 80
```

---

## 🤖 AI Agent

The **HYDRA Agent** runs autonomously every 10 seconds:

```
SCAN ALL 8 DAMS
    │
    ▼
LSTM FORECAST (+24h per dam)
    │
    ▼
RISK ASSESSMENT
  SAFE (< 75%)   → Monitor
  WATCH (75-83%) → Alert operator
  HIGH (83-90%)  → Initiate preventive transfer
  CRITICAL (>90%)→ Emergency transfer + gate open
    │
    ▼
FIND BEST TARGET DAM (canal network pathfinding)
    │
    ▼
OPEN GATES → START TRANSFER → MONITOR
    │
    ▼ (source dam fill ≤ 76%)
CLOSE GATES → LOG COMPLETION
```

---

## 🧠 LSTM Model

```
Input: (batch, 48h, 7 features)
  features: [water_level, flow_in, flow_out, rainfall, pressure, temp, seismic]

Architecture:
  Input Projection → Linear(7→128) + LayerNorm + GELU
  LSTM Layer 1     → 128 units, tanh, dropout 0.2
  LSTM Layer 2     → 128 units, tanh, dropout 0.2  
  Attention        → Scaled dot-product, 8 heads
  Dense Head       → Linear(128→64) + GELU + Linear(64→24)
  Uncertainty Head → Linear(128→24) + Softplus (variance)

Output: (batch, 24h) predicted water level % + uncertainty bounds
```

**Test Set Performance:**
| Metric | Value |
|--------|-------|
| MAE    | 0.48% |
| RMSE   | 0.61% |
| R²     | 0.9923 |
| F1 (Flood Risk) | 0.961 |

---

## 📡 API

| Method | Endpoint               | Description           |
|--------|------------------------|-----------------------|
| `GET`  | `/api/dams`            | All dam states        |
| `GET`  | `/api/dams/{id}`       | Single dam detail     |
| `GET`  | `/api/agent`           | Agent state + log     |
| `POST` | `/api/agent/toggle`    | Enable/disable agent  |
| `POST` | `/api/gates/{dam}/{g}` | Manual gate control   |
| `GET`  | `/api/connections`     | Canal network graph   |
| `WS`   | `/ws`                  | Live state stream (1s)|

---

## 🎨 Dashboard Tabs

| Tab        | Content |
|------------|---------|
| AI AGENT   | Agent status, active transfers with particle animation, dam grid, decision log |
| DASHBOARD  | Selected dam deep-dive — fill bar, sensors, 48h history, LSTM forecast |
| NETWORK    | Interactive SVG topology map with animated canal flows + gate controls |
| FORECAST   | All 8 dams' 24h LSTM predictions with 95% confidence intervals |
| SENSORS    | Real-time sensor cards for all 8 dams |
| AI MODEL   | LSTM architecture, loss curves, feature importance, metrics |

---

## 🔔 Notifications (Coming Soon)

The notification system is implemented as a **future feature** (visible but locked in UI):
- SMS alerts via Twilio
- Email digest via SendGrid  
- Telegram Bot
- Push notifications (PWA)
- Webhook API for custom integrations

To activate: implement `backend/notifications.py` and connect to the existing trigger hooks in `agent.py`.

---

## 🌍 Monitored Dams (Morocco)

| ID | Dam              | Region      | Capacity (Mm³) |
|----|------------------|-------------|----------------|
| D1 | Bin El Ouidane   | Beni-Mellal | 1,384          |
| D2 | Al Wahda         | Ouazzane    | 3,793          |
| D3 | Oued Makhazine   | Larache     | 718            |
| D4 | Hassan II        | Midelt      | 403            |
| D5 | Mansour Eddahbi  | Ouarzazate  | 560            |
| D6 | Idriss I         | Fès         | 1,186          |
| D7 | Mohamed V        | Nador       | 727            |
| D8 | Allal Al Fassi   | Sefrou      | 63             |

---

## 🏆 Hackathon Team

Built with ❤️ using Python · FastAPI · PyTorch · React · Recharts · Vite
