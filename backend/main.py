"""
HydraNet FastAPI Backend
=========================
WebSocket + REST API server for the HydraNet dashboard.

Endpoints:
  GET  /api/dams            — all dam states
  GET  /api/dams/{id}       — single dam
  GET  /api/agent           — agent state
  POST /api/agent/toggle    — enable/disable agent
  POST /api/gates/{dam}/{g} — manual gate control
  GET  /api/alerts          — alert history
  GET  /api/connections     — canal network
  WS   /ws                  — live stream (1s updates)

Start:
  uvicorn main:app --reload --host 0.0.0.0 --port 8000
"""

import asyncio
import json
import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from state_store import StateStore
from agent import HydraAgent

# ──────────────────────────────────────────────
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(name)s] %(message)s")
logger = logging.getLogger("hydranet")

# ──────────────────────────────────────────────
#  GLOBALS
# ──────────────────────────────────────────────

store = StateStore()
agent = HydraAgent(store)


# ──────────────────────────────────────────────
#  LIFESPAN
# ──────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Start agent + simulation loop
    await agent.start()
    task = asyncio.create_task(simulation_loop())
    logger.info("HydraNet backend started")
    yield
    await agent.stop()
    task.cancel()
    logger.info("HydraNet backend stopped")


async def simulation_loop():
    """Updates dam state every second and broadcasts to WS clients."""
    while True:
        await asyncio.sleep(1)
        store.simulate_tick(agent.transfers)
        # Broadcast to all connected WS clients
        if ws_manager.active:
            payload = build_ws_payload()
            await ws_manager.broadcast(payload)


def build_ws_payload() -> str:
    return json.dumps({
        "type":        "state",
        "dams":        store.get_all_dams(),
        "agent":       agent.get_state(),
        "connections": store.get_connections(),
        "tick":        store.get_tick(),
    }, default=str)


# ──────────────────────────────────────────────
#  FASTAPI APP
# ──────────────────────────────────────────────

app = FastAPI(
    title="HydraNet API",
    description="AI-powered Dam & Flood Management System",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ──────────────────────────────────────────────
#  WEBSOCKET MANAGER
# ──────────────────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)
        logger.info(f"WS connected. Total: {len(self.active)}")

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)
        logger.info(f"WS disconnected. Total: {len(self.active)}")

    async def broadcast(self, message: str):
        dead = []
        for ws in self.active:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


ws_manager = ConnectionManager()


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws_manager.connect(ws)
    # Send initial state immediately
    await ws.send_text(build_ws_payload())
    try:
        while True:
            data = await ws.receive_text()
            msg  = json.loads(data)
            # Handle commands from frontend
            if msg.get("cmd") == "agent_toggle":
                agent.set_enabled(msg.get("value", True))
            elif msg.get("cmd") == "gate_open":
                agent.manual_open_gate(msg["dam_id"], msg["gate_id"])
            elif msg.get("cmd") == "gate_close":
                agent.manual_close_gate(msg["dam_id"], msg["gate_id"])
    except WebSocketDisconnect:
        ws_manager.disconnect(ws)


# ──────────────────────────────────────────────
#  REST ENDPOINTS
# ──────────────────────────────────────────────

@app.get("/")
async def root():
    return {"status": "ok", "system": "HydraNet v3.0", "dams": len(store.get_all_dams())}


@app.get("/api/dams")
async def get_dams():
    return store.get_all_dams()


@app.get("/api/dams/{dam_id}")
async def get_dam(dam_id: str):
    dam = store.get_dam(dam_id)
    if not dam:
        raise HTTPException(404, f"Dam {dam_id} not found")
    return dam


@app.get("/api/agent")
async def get_agent():
    return agent.get_state()


class AgentToggle(BaseModel):
    enabled: bool

@app.post("/api/agent/toggle")
async def toggle_agent(body: AgentToggle):
    agent.set_enabled(body.enabled)
    return {"status": "ok", "enabled": body.enabled}


class GateCommand(BaseModel):
    action: str   # "open" | "close"

@app.post("/api/gates/{dam_id}/{gate_id}")
async def gate_control(dam_id: str, gate_id: str, body: GateCommand):
    dam = store.get_dam(dam_id)
    if not dam:
        raise HTTPException(404, f"Dam {dam_id} not found")
    if body.action == "open":
        agent.manual_open_gate(dam_id, gate_id)
    else:
        agent.manual_close_gate(dam_id, gate_id)
    return {"status": "ok", "dam_id": dam_id, "gate_id": gate_id, "action": body.action}


@app.get("/api/alerts")
async def get_alerts():
    return store.get_alerts()


@app.get("/api/connections")
async def get_connections():
    return store.get_connections()


@app.get("/api/health")
async def health():
    return {
        "status":    "healthy",
        "tick":      store.get_tick(),
        "ws_clients": len(ws_manager.active),
        "agent_enabled": agent.enabled,
        "active_transfers": len(agent.transfers),
    }
