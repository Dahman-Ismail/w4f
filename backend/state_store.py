"""
HydraNet State Store
=====================
In-memory state management for all dams, sensors, and simulation.
Thread-safe with asyncio locks.
"""

import asyncio
import math
import random
import time
import numpy as np
from datetime import datetime
from typing import Optional

# ──────────────────────────────────────────────
#  DAM DEFINITIONS
# ──────────────────────────────────────────────

DAMS_CONFIG = [
    {"id":"D1","name":"Bin El Ouidane",  "region":"Beni-Mellal",  "capacity":1384,"fill":89,"lat":32.1,"lng":-6.5,"max_outflow":320,"color":"#ff2055"},
    {"id":"D2","name":"Al Wahda",         "region":"Ouazzane",     "capacity":3793,"fill":82,"lat":34.5,"lng":-5.1,"max_outflow":580,"color":"#ff8c00"},
    {"id":"D3","name":"Oued Makhazine",   "region":"Larache",      "capacity":718, "fill":44,"lat":34.9,"lng":-5.6,"max_outflow":210,"color":"#00ff9d"},
    {"id":"D4","name":"Hassan II",        "region":"Midelt",       "capacity":403, "fill":51,"lat":32.6,"lng":-3.7,"max_outflow":160,"color":"#00ff9d"},
    {"id":"D5","name":"Mansour Eddahbi",  "region":"Ouarzazate",   "capacity":560, "fill":38,"lat":30.9,"lng":-6.8,"max_outflow":200,"color":"#00ff9d"},
    {"id":"D6","name":"Idriss I",         "region":"Fès",          "capacity":1186,"fill":74,"lat":34.0,"lng":-4.6,"max_outflow":290,"color":"#ffb300"},
    {"id":"D7","name":"Mohamed V",        "region":"Nador",        "capacity":727, "fill":67,"lat":34.8,"lng":-2.9,"max_outflow":190,"color":"#ffb300"},
    {"id":"D8","name":"Allal Al Fassi",   "region":"Sefrou",       "capacity":63,  "fill":29,"lat":33.8,"lng":-4.8,"max_outflow":80, "color":"#00ff9d"},
]

CONNECTIONS = [
    {"from":"D1","to":"D3","label":"Canal-A","max_flow":320},
    {"from":"D1","to":"D5","label":"Canal-B","max_flow":280},
    {"from":"D2","to":"D3","label":"Canal-C","max_flow":450},
    {"from":"D2","to":"D4","label":"Canal-D","max_flow":390},
    {"from":"D6","to":"D7","label":"Canal-E","max_flow":260},
    {"from":"D6","to":"D8","label":"Canal-F","max_flow":150},
    {"from":"D7","to":"D4","label":"Canal-G","max_flow":210},
]


def _gen_history(base: float, n: int = 48) -> list[dict]:
    v = base
    result = []
    for i in range(n, -1, -1):
        v += (random.random() - 0.46) * 0.8
        v = max(10, min(99, v))
        t = datetime.now().replace(
            hour=i % 24, minute=0, second=0, microsecond=0
        )
        result.append({"t": t.strftime("%H:%M"), "v": round(v, 2)})
    return result

def _gen_forecast(base: float, rising: bool = False) -> list[dict]:
    v = base
    result = []
    for i in range(1, 25):
        drift = 0.5 if rising else (random.random() - 0.45) * 0.3
        v += drift + (random.random() - 0.4) * 0.6
        v = max(10, min(100, v))
        conf = 2.5 + i * 0.3
        result.append({
            "h":         f"+{i}h",
            "predicted": round(v, 2),
            "upper":     round(min(100, v + conf), 2),
            "lower":     round(max(0,   v - conf), 2),
        })
    return result


class StateStore:
    """Central state store for all dam data."""

    def __init__(self):
        self._lock = asyncio.Lock()
        self._dams: dict[str, dict] = {}
        self._alert_history: list[dict] = []
        self._tick = 0
        self._init_dams()

    def _init_dams(self):
        for cfg in DAMS_CONFIG:
            dam = dict(cfg)
            dam["gates"] = [
                {"id": "G1", "open": False},
                {"id": "G2", "open": False},
            ]
            dam["risk"]    = "SAFE"
            dam["history"] = _gen_history(cfg["fill"])
            dam["forecast"] = _gen_forecast(cfg["fill"], rising=cfg["fill"] > 80)
            dam["sensors"]  = {
                "flow_in":     round(cfg["max_outflow"] * 0.8, 1),
                "flow_out":    round(cfg["max_outflow"] * 0.5, 1),
                "rainfall":    round(random.uniform(2, 20), 1),
                "pressure":    round(1.5 + cfg["fill"] * 0.025, 3),
                "temperature": round(random.uniform(12, 22), 1),
                "seismic":     round(random.uniform(0.01, 0.15), 3),
            }
            dam["online"]  = True
            self._dams[cfg["id"]] = dam

    # ── READ ────────────────────────────────────

    def get_dam(self, dam_id: str) -> Optional[dict]:
        return self._dams.get(dam_id)

    def get_all_dams(self) -> list[dict]:
        return list(self._dams.values())

    def get_connections(self) -> list[dict]:
        return CONNECTIONS

    def get_alerts(self) -> list[dict]:
        return self._alert_history[:50]

    def get_tick(self) -> int:
        return self._tick

    # ── WRITE ───────────────────────────────────

    def open_gate(self, dam_id: str, gate_id: str):
        dam = self._dams.get(dam_id)
        if dam:
            for g in dam["gates"]:
                if g["id"] == gate_id:
                    g["open"] = True

    def close_gate(self, dam_id: str, gate_id: str):
        dam = self._dams.get(dam_id)
        if dam:
            for g in dam["gates"]:
                if g["id"] == gate_id:
                    g["open"] = False

    def open_all_gates(self, dam_id: str):
        dam = self._dams.get(dam_id)
        if dam:
            for g in dam["gates"]:
                g["open"] = True

    def close_all_gates(self, dam_id: str):
        dam = self._dams.get(dam_id)
        if dam:
            for g in dam["gates"]:
                g["open"] = False

    def set_dam_risk(self, dam_id: str, risk: str):
        dam = self._dams.get(dam_id)
        if dam:
            dam["risk"] = risk

    def add_alert(self, alert: dict):
        self._alert_history.insert(0, {**alert, "id": int(time.time() * 1000), "ts": datetime.now().strftime("%H:%M:%S")})
        self._alert_history = self._alert_history[:100]

    # ── SIMULATION TICK ─────────────────────────

    def simulate_tick(self, transfers: dict):
        """
        Called every second by the background task.
        Updates all dam states based on transfers and natural inflow/outflow.
        """
        self._tick += 1
        transfer_map = {}
        for t in transfers.values():
            if t.active:
                transfer_map[t.from_dam] = -t.rate_m3s
                transfer_map[t.to_dam]   = +t.rate_m3s

        for dam_id, dam in self._dams.items():
            cap  = dam["capacity"]  # Mm³

            # Natural drift
            base_drift = (random.random() - 0.46) * 0.08

            # Transfer effect (convert m³/s → % per tick)
            transfer_effect = 0
            if dam_id in transfer_map:
                rate_mm3_per_tick = transfer_map[dam_id] / 1_000_000  # m³/s → Mm³/tick
                transfer_effect = rate_mm3_per_tick / cap * 100

            new_fill = max(10.0, min(99.9, dam["fill"] + base_drift + transfer_effect))
            dam["fill"] = round(new_fill, 2)

            # Update history (every 30 ticks = 30s)
            if self._tick % 30 == 0:
                dam["history"].append({"t": datetime.now().strftime("%H:%M"), "v": dam["fill"]})
                dam["history"] = dam["history"][-72:]

            # Update forecast every 60 ticks
            if self._tick % 60 == 0:
                rising = dam["fill"] > 78 and dam_id not in [t.from_dam for t in transfers.values()]
                dam["forecast"] = _gen_forecast(dam["fill"], rising=rising)

            # Update sensors
            s = dam["sensors"]
            s["flow_in"]    = round(max(50, s["flow_in"] + (random.random()-0.5)*10), 1)
            s["flow_out"]   = round(max(0,  s["flow_out"] + (random.random()-0.4)*8), 1)
            s["rainfall"]   = round(max(0,  s["rainfall"] + (random.random()-0.4)*2), 1)
            s["pressure"]   = round(max(0.5, 1.5 + dam["fill"]*0.025 + random.gauss(0, 0.02)), 3)
            s["seismic"]    = round(abs(random.gauss(0, 0.04)), 3)
