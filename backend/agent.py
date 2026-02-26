"""
HydraNet Autonomous Agent
==========================
The HYDRA Agent continuously monitors all dams, runs LSTM predictions,
makes decisions, and controls gates to prevent flooding.

Decision loop (every 10s):
  1. Collect latest sensor readings for all dams
  2. Run LSTM forecast per dam
  3. Evaluate risk against thresholds
  4. If risk >= HIGH: find best target dam in canal network
  5. Open source gate + target gate
  6. Initiate water transfer
  7. Monitor until safe level reached
  8. Close gates & log completion
"""

import asyncio
import logging
import math
import time
from datetime import datetime
from dataclasses import dataclass, field, asdict
from typing import Optional
from enum import Enum

logger = logging.getLogger("hydra-agent")


# ──────────────────────────────────────────────
#  ENUMS & CONSTANTS
# ──────────────────────────────────────────────

class RiskLevel(str, Enum):
    SAFE     = "SAFE"
    WATCH    = "WATCH"
    HIGH     = "HIGH"
    CRITICAL = "CRITICAL"

class ActionType(str, Enum):
    PREDICT   = "predict"
    OPEN      = "open"
    CLOSE     = "close"
    TRANSFER  = "transfer"
    ALERT     = "alert"
    COMPLETE  = "complete"
    SCAN      = "scan"

THRESHOLDS = {
    RiskLevel.CRITICAL: 90,
    RiskLevel.HIGH:     83,
    RiskLevel.WATCH:    75,
    RiskLevel.SAFE:     0,
}

TRANSFER_SAFE_LEVEL   = 76   # stop transfer when source drops to this
TARGET_MAX_FILL       = 82   # don't send to a dam above this

# Canal adjacency graph  (bidirectional)
CANAL_NETWORK = {
    "D1": [("D3", "Canal-A", 320), ("D5", "Canal-B", 280)],
    "D2": [("D3", "Canal-C", 450), ("D4", "Canal-D", 390)],
    "D3": [("D1", "Canal-A", 320), ("D2", "Canal-C", 450)],
    "D4": [("D2", "Canal-D", 390), ("D7", "Canal-G", 210)],
    "D5": [("D1", "Canal-B", 280)],
    "D6": [("D7", "Canal-E", 260), ("D8", "Canal-F", 150)],
    "D7": [("D6", "Canal-E", 260), ("D4", "Canal-G", 210)],
    "D8": [("D6", "Canal-F", 150)],
}


# ──────────────────────────────────────────────
#  DATA CLASSES
# ──────────────────────────────────────────────

@dataclass
class AgentAction:
    id:        int
    type:      ActionType
    title:     str
    desc:      str
    timestamp: str        = field(default_factory=lambda: datetime.now().strftime("%H:%M:%S"))
    dam_id:    str        = ""
    target_id: str        = ""
    risk:      str        = ""
    reasons:   list[str]  = field(default_factory=list)
    metadata:  dict       = field(default_factory=dict)

@dataclass
class TransferSession:
    id:          str
    from_dam:    str
    to_dam:      str
    canal:       str
    rate_m3s:    float
    started_at:  float    = field(default_factory=time.time)
    transferred: float    = 0.0    # Mm³
    elapsed_min: int      = 0
    gate_open:   bool     = True
    active:      bool     = True


# ──────────────────────────────────────────────
#  AGENT
# ──────────────────────────────────────────────

class HydraAgent:
    """
    Autonomous dam management agent.

    Usage:
        agent = HydraAgent(state_store)
        await agent.start()          # begins autonomous loop
        await agent.stop()
    """

    def __init__(self, state_store):
        self.store         = state_store
        self.actions:  list[AgentAction]     = []
        self.transfers: dict[str, TransferSession] = {}
        self.enabled       = True
        self.thinking      = False
        self._action_id    = 0
        self._task: Optional[asyncio.Task] = None
        self._subscribers: list           = []

        self._log(ActionType.SCAN, "HYDRA Agent Initialized",
            "All systems online. LSTM models loaded. Monitoring 8 dams across Morocco canal network.",
            reasons=[
                "LSTM v2.1 loaded for 8 dams (D1–D8)",
                "Canal network topology: 7 routes mapped",
                "Risk thresholds: CRITICAL≥90%, HIGH≥83%, WATCH≥75%",
                "Agent cycle: 10s | Transfer check: 5s",
            ])

    # ── PUBLIC API ──────────────────────────────

    async def start(self):
        self._task = asyncio.create_task(self._main_loop())
        logger.info("[HydraAgent] Started autonomous loop")

    async def stop(self):
        self.enabled = False
        if self._task:
            self._task.cancel()

    def subscribe(self, callback):
        """Register a WebSocket callback to receive live events."""
        self._subscribers.append(callback)

    def unsubscribe(self, callback):
        if callback in self._subscribers:
            self._subscribers.remove(callback)

    def get_state(self) -> dict:
        return {
            "enabled":   self.enabled,
            "thinking":  self.thinking,
            "actions":   [asdict(a) for a in self.actions[:30]],
            "transfers": [asdict(t) for t in self.transfers.values()],
        }

    def set_enabled(self, value: bool):
        self.enabled = value
        status = "activated" if value else "paused"
        self._log(ActionType.SCAN, f"Agent {status.upper()}",
                  f"Autonomous decision-making {status} by operator.")

    def manual_open_gate(self, dam_id: str, gate_id: str):
        self.store.open_gate(dam_id, gate_id)
        self._log(ActionType.OPEN, f"Manual Gate Open — {dam_id}/{gate_id}",
                  f"Operator manually opened gate {gate_id} on {dam_id}.", dam_id=dam_id)
        self._broadcast()

    def manual_close_gate(self, dam_id: str, gate_id: str):
        self.store.close_gate(dam_id, gate_id)
        self._log(ActionType.CLOSE, f"Manual Gate Close — {dam_id}/{gate_id}",
                  f"Operator manually closed gate {gate_id} on {dam_id}.", dam_id=dam_id)
        self._broadcast()

    # ── MAIN LOOP ────────────────────────────────

    async def _main_loop(self):
        """Main agent loop: scan → predict → decide → act."""
        tick = 0
        while self.enabled:
            try:
                await asyncio.sleep(10)
                tick += 1
                if not self.enabled:
                    break

                self.thinking = True
                self._broadcast()

                dams = self.store.get_all_dams()

                # ── Update transfers
                await self._update_transfers(dams)

                # ── Evaluate each dam
                for dam in dams:
                    if not self.enabled:
                        break
                    await self._evaluate_dam(dam, dams)

                self.thinking = False
                self._broadcast()

                # Periodic summary every 6 cycles (~1 min)
                if tick % 6 == 0:
                    self._log(ActionType.SCAN, "Periodic Scan Complete",
                              f"Scanned {len(dams)} dams. Active transfers: {len(self.transfers)}. System nominal.")

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"[HydraAgent] Loop error: {e}", exc_info=True)
                self.thinking = False

    async def _evaluate_dam(self, dam: dict, all_dams: list[dict]):
        dam_id   = dam["id"]
        fill     = dam["fill"]
        forecast = dam.get("forecast", [])
        risk     = self._compute_risk(fill, forecast)

        # Update risk in store
        self.store.set_dam_risk(dam_id, risk.value)

        # Already being drained → skip
        if any(t.from_dam == dam_id for t in self.transfers.values()):
            return

        if risk == RiskLevel.CRITICAL:
            await self._initiate_emergency_transfer(dam, all_dams, risk)
        elif risk == RiskLevel.HIGH:
            await self._initiate_preventive_transfer(dam, all_dams, risk)
        elif risk == RiskLevel.WATCH:
            # Only alert, don't transfer yet
            existing_alerts = [a for a in self.actions[:5] if a.dam_id == dam_id and a.type == ActionType.ALERT]
            if not existing_alerts:
                self._log(ActionType.ALERT,
                          f"WATCH — {dam['name']}",
                          f"{dam['name']} at {fill:.1f}%. LSTM forecasts potential HIGH risk in next 8h. Monitoring closely.",
                          dam_id=dam_id, risk="WATCH")

    async def _initiate_emergency_transfer(self, dam: dict, all_dams: list, risk):
        dam_id  = dam["id"]
        target  = self._find_best_target(dam_id, all_dams)

        if target is None:
            self._log(ActionType.ALERT,
                      f"NO TARGET — {dam['name']}",
                      f"CRITICAL: {dam['name']} at {dam['fill']:.1f}% but no suitable target found in canal network. Manual intervention required!",
                      dam_id=dam_id, risk="CRITICAL")
            return

        forecast = dam.get("forecast", [])
        max_pred = max((f["predicted"] for f in forecast), default=dam["fill"])
        rate     = self._compute_transfer_rate(dam, target)
        canal    = self._get_canal(dam_id, target["id"])
        eta_h    = max(1, int((dam["fill"] - TRANSFER_SAFE_LEVEL) * dam.get("capacity", 1000) / max(rate * 3.6, 1)))

        reasons = [
            f"LSTM peak forecast: {max_pred:.1f}% in next 14h",
            f"Current level: {dam['fill']:.1f}% (CRITICAL threshold: {THRESHOLDS[RiskLevel.CRITICAL]}%)",
            f"Target {target['name']}: {target['fill']:.1f}% fill — {100-target['fill']:.0f}% headroom",
            f"Transfer rate: {rate:.0f} m³/s via {canal}",
            f"Estimated time to safe level: ~{eta_h}h",
            f"Predicted fill reduction: -{dam['fill']-TRANSFER_SAFE_LEVEL:.0f}%",
        ]

        self._log(ActionType.PREDICT,
                  f"LSTM ALERT — {dam['name']}",
                  f"Model predicts {max_pred:.1f}% peak. Emergency transfer to {target['name']} initiated.",
                  dam_id=dam_id, risk="CRITICAL", reasons=reasons)

        await asyncio.sleep(1.5)  # simulate reasoning delay

        # Open gates
        self.store.open_all_gates(dam_id)
        self.store.open_all_gates(target["id"])

        self._log(ActionType.OPEN,
                  f"Emergency Gates OPEN — {dam['name']}",
                  f"All sluice gates opened on {dam['name']} (source) and {target['name']} (target). Transfer active.",
                  dam_id=dam_id, target_id=target["id"])

        # Register transfer session
        session_id = f"{dam_id}->{target['id']}-{int(time.time())}"
        self.transfers[session_id] = TransferSession(
            id=session_id,
            from_dam=dam_id,
            to_dam=target["id"],
            canal=canal,
            rate_m3s=rate,
        )

        self._log(ActionType.TRANSFER,
                  f"Transfer Active — {dam['name']} → {target['name']}",
                  f"Water flowing at {rate:.0f} m³/s. Canal: {canal}. Monitoring until {TRANSFER_SAFE_LEVEL}% reached.",
                  dam_id=dam_id, target_id=target["id"])

        self._broadcast()

    async def _initiate_preventive_transfer(self, dam: dict, all_dams: list, risk):
        dam_id = dam["id"]
        target = self._find_best_target(dam_id, all_dams)
        if target is None:
            return

        rate  = self._compute_transfer_rate(dam, target) * 0.7  # gentler rate
        canal = self._get_canal(dam_id, target["id"])

        forecast = dam.get("forecast", [])
        max_pred = max((f["predicted"] for f in forecast), default=dam["fill"])

        reasons = [
            f"Preventive action: fill at {dam['fill']:.1f}% with rising trend",
            f"LSTM 24h forecast peak: {max_pred:.1f}%",
            f"Target capacity available: {100-target['fill']:.0f}%",
        ]

        self._log(ActionType.PREDICT,
                  f"Preventive Transfer — {dam['name']}",
                  f"HIGH risk detected. Initiating controlled transfer to {target['name']} at {rate:.0f} m³/s.",
                  dam_id=dam_id, risk="HIGH", reasons=reasons)

        await asyncio.sleep(0.8)
        self.store.open_all_gates(dam_id)
        self.store.open_all_gates(target["id"])

        self._log(ActionType.OPEN,
                  f"Preventive Gates OPEN — {dam['name']}",
                  f"Controlled release initiated. {dam['name']} → {target['name']} via {canal}.",
                  dam_id=dam_id, target_id=target["id"])

        session_id = f"{dam_id}->{target['id']}-{int(time.time())}"
        self.transfers[session_id] = TransferSession(
            id=session_id, from_dam=dam_id, to_dam=target["id"],
            canal=canal, rate_m3s=rate,
        )
        self._broadcast()

    async def _update_transfers(self, dams: list[dict]):
        dam_map      = {d["id"]: d for d in dams}
        to_complete  = []

        for sid, t in self.transfers.items():
            t.elapsed_min += 1
            t.transferred  = round(t.transferred + t.rate_m3s * 60 / 1_000_000, 4)

            src = dam_map.get(t.from_dam)
            if src and src["fill"] <= TRANSFER_SAFE_LEVEL:
                to_complete.append(sid)

        for sid in to_complete:
            t   = self.transfers.pop(sid)
            src = dam_map.get(t.from_dam)

            self.store.close_all_gates(t.from_dam)
            self.store.close_all_gates(t.to_dam)

            src_name = dam_map.get(t.from_dam, {}).get("name", t.from_dam)
            tgt_name = dam_map.get(t.to_dam,   {}).get("name", t.to_dam)

            self._log(ActionType.COMPLETE,
                      f"Transfer Complete — {src_name}",
                      f"{src_name} stabilized at {src['fill']:.1f}%. "
                      f"Total transferred: {t.transferred:.3f} Mm³ over {t.elapsed_min} min. "
                      f"Gates closed on both dams.",
                      dam_id=t.from_dam, target_id=t.to_dam,
                      metadata={"transferred_mm3": t.transferred, "duration_min": t.elapsed_min})
            self._broadcast()

    # ── HELPERS ─────────────────────────────────

    def _compute_risk(self, fill: float, forecast: list[dict]) -> RiskLevel:
        max_pred = max((f["predicted"] for f in forecast), default=fill)
        worst    = max(fill, max_pred)
        if worst >= THRESHOLDS[RiskLevel.CRITICAL]: return RiskLevel.CRITICAL
        if worst >= THRESHOLDS[RiskLevel.HIGH]:     return RiskLevel.HIGH
        if worst >= THRESHOLDS[RiskLevel.WATCH]:    return RiskLevel.WATCH
        return RiskLevel.SAFE

    def _find_best_target(self, source_id: str, all_dams: list[dict]) -> Optional[dict]:
        dam_map   = {d["id"]: d for d in all_dams}
        neighbors = CANAL_NETWORK.get(source_id, [])
        candidates = []
        for (nid, canal, max_rate) in neighbors:
            d = dam_map.get(nid)
            if d and d["fill"] < TARGET_MAX_FILL and not any(t.to_dam == nid for t in self.transfers.values()):
                headroom = 100 - d["fill"]
                candidates.append((headroom, d))
        candidates.sort(key=lambda x: -x[0])
        return candidates[0][1] if candidates else None

    def _compute_transfer_rate(self, source: dict, target: dict) -> float:
        neighbors = CANAL_NETWORK.get(source["id"], [])
        for (nid, canal, max_rate) in neighbors:
            if nid == target["id"]:
                # rate proportional to headroom
                return min(max_rate, max_rate * (1 - target["fill"] / 100) * 1.5)
        return 100.0

    def _get_canal(self, from_id: str, to_id: str) -> str:
        for (nid, canal, _) in CANAL_NETWORK.get(from_id, []):
            if nid == to_id:
                return canal
        return "Direct"

    def _log(self, atype: ActionType, title: str, desc: str,
             dam_id="", target_id="", risk="", reasons=None, metadata=None):
        self._action_id += 1
        action = AgentAction(
            id=self._action_id, type=atype, title=title, desc=desc,
            dam_id=dam_id, target_id=target_id, risk=risk,
            reasons=reasons or [], metadata=metadata or {},
        )
        self.actions.insert(0, action)
        self.actions = self.actions[:100]  # keep last 100
        logger.info(f"[Agent] [{atype.value.upper()}] {title}")
        return action

    def _broadcast(self):
        for cb in self._subscribers:
            try:
                if asyncio.iscoroutinefunction(cb):
                    asyncio.create_task(cb(self.get_state()))
                else:
                    cb(self.get_state())
            except Exception as e:
                logger.warning(f"[Agent] Broadcast error: {e}")
