"""
HydraNet LSTM Model
===================
Multi-variate LSTM with Attention for dam water level forecasting.
Architecture: Input → LSTM × 2 → Attention → Dense → Output (24h forecast)

Input features (7):
  0: water_level_pct    — current fill percentage
  1: flow_rate_in       — inflow m³/s
  2: flow_rate_out      — outflow m³/s
  3: rainfall_mm        — precipitation mm/h
  4: pressure_mpa       — gate pressure MPa
  5: temperature_c      — water temperature °C
  6: seismic_g          — seismic acceleration g

Output: (24,) — predicted water level % for next 24 hours
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
from pathlib import Path


# ──────────────────────────────────────────────
#  ATTENTION MECHANISM
# ──────────────────────────────────────────────

class ScaledDotAttention(nn.Module):
    """Scaled dot-product attention over LSTM hidden states."""

    def __init__(self, hidden_dim: int):
        super().__init__()
        self.scale = hidden_dim ** 0.5
        self.query  = nn.Linear(hidden_dim, hidden_dim, bias=False)
        self.key    = nn.Linear(hidden_dim, hidden_dim, bias=False)
        self.value  = nn.Linear(hidden_dim, hidden_dim, bias=False)
        self.out    = nn.Linear(hidden_dim, hidden_dim)

    def forward(self, x: torch.Tensor):
        # x: (batch, seq_len, hidden_dim)
        Q = self.query(x)
        K = self.key(x)
        V = self.value(x)
        scores = torch.bmm(Q, K.transpose(1, 2)) / self.scale   # (B, S, S)
        weights = F.softmax(scores, dim=-1)
        context = torch.bmm(weights, V)                           # (B, S, H)
        return self.out(context), weights


# ──────────────────────────────────────────────
#  HYDRANET LSTM CORE
# ──────────────────────────────────────────────

class HydraNetLSTM(nn.Module):
    """
    Two-layer stacked LSTM + Attention + projection head.

    Args:
        input_size   : number of input features (default 7)
        hidden_size  : LSTM hidden units (default 128)
        num_layers   : LSTM layers (default 2)
        lookback     : input sequence length in hours (default 48)
        forecast_h   : output forecast horizon in hours (default 24)
        dropout      : dropout probability (default 0.2)
    """

    def __init__(
        self,
        input_size:  int = 7,
        hidden_size: int = 128,
        num_layers:  int = 2,
        lookback:    int = 48,
        forecast_h:  int = 24,
        dropout:     float = 0.20,
    ):
        super().__init__()
        self.input_size  = input_size
        self.hidden_size = hidden_size
        self.num_layers  = num_layers
        self.lookback    = lookback
        self.forecast_h  = forecast_h

        # ── Feature projection
        self.input_proj = nn.Sequential(
            nn.Linear(input_size, hidden_size),
            nn.LayerNorm(hidden_size),
            nn.GELU(),
        )

        # ── LSTM stack
        self.lstm = nn.LSTM(
            input_size  = hidden_size,
            hidden_size = hidden_size,
            num_layers  = num_layers,
            batch_first = True,
            dropout     = dropout if num_layers > 1 else 0.0,
        )

        # ── Attention
        self.attention = ScaledDotAttention(hidden_size)

        # ── Output head
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(hidden_size, 64),
            nn.GELU(),
            nn.LayerNorm(64),
            nn.Linear(64, forecast_h),
        )

        # ── Uncertainty head (variance estimation)
        self.uncertainty_head = nn.Sequential(
            nn.Linear(hidden_size, 32),
            nn.GELU(),
            nn.Linear(32, forecast_h),
            nn.Softplus(),          # always positive
        )

        self._init_weights()

    def _init_weights(self):
        for name, p in self.named_parameters():
            if "weight_ih" in name:
                nn.init.xavier_uniform_(p)
            elif "weight_hh" in name:
                nn.init.orthogonal_(p)
            elif "bias" in name:
                nn.init.zeros_(p)

    def forward(self, x: torch.Tensor):
        """
        x : (batch, lookback, input_size)
        returns:
            pred      : (batch, forecast_h)  — mean predictions
            variance  : (batch, forecast_h)  — uncertainty estimates
            attn_w    : (batch, seq, seq)     — attention weights
        """
        z = self.input_proj(x)                          # (B, T, H)
        lstm_out, _ = self.lstm(z)                      # (B, T, H)
        attended, attn_w = self.attention(lstm_out)     # (B, T, H)
        ctx = attended[:, -1, :]                        # last step  (B, H)
        pred     = self.head(ctx)                       # (B, 24)
        variance = self.uncertainty_head(ctx)           # (B, 24)
        return pred, variance, attn_w

    @torch.no_grad()
    def predict(self, x: np.ndarray) -> dict:
        """
        Convenience method for inference.
        x : numpy array (lookback, input_size)
        returns dict with keys: predicted, upper_ci, lower_ci, variance
        """
        self.eval()
        tensor = torch.FloatTensor(x).unsqueeze(0)     # (1, T, F)
        pred, var, attn = self(tensor)
        pred_np = pred[0].numpy()
        std_np  = torch.sqrt(var[0]).numpy()
        return {
            "predicted":  pred_np.tolist(),
            "upper_ci":   (pred_np + 1.96 * std_np).clip(0, 100).tolist(),
            "lower_ci":   (pred_np - 1.96 * std_np).clip(0, 100).tolist(),
            "variance":   var[0].numpy().tolist(),
            "attention":  attn[0].numpy().tolist(),
        }


# ──────────────────────────────────────────────
#  RISK CLASSIFIER
# ──────────────────────────────────────────────

class FloodRiskClassifier(nn.Module):
    """
    Lightweight MLP that classifies flood risk from LSTM features.
    Classes: 0=SAFE, 1=WATCH, 2=HIGH, 3=CRITICAL
    """

    def __init__(self, input_dim: int = 128, num_classes: int = 4):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 64),
            nn.ReLU(),
            nn.Dropout(0.15),
            nn.Linear(64, 32),
            nn.ReLU(),
            nn.Linear(32, num_classes),
        )
        self.classes = ["SAFE", "WATCH", "HIGH", "CRITICAL"]

    def forward(self, features: torch.Tensor) -> torch.Tensor:
        return self.net(features)

    @torch.no_grad()
    def classify(self, features: torch.Tensor) -> tuple:
        logits = self(features)
        probs  = F.softmax(logits, dim=-1)
        cls    = int(probs.argmax(dim=-1).item())
        return self.classes[cls], probs[0].numpy().tolist()


# ──────────────────────────────────────────────
#  MODEL MANAGER  (load / save / inference)
# ──────────────────────────────────────────────

class ModelManager:
    """Manages LSTM models per dam — one model per dam."""

    CHECKPOINT_DIR = Path(__file__).parent / "checkpoints"

    def __init__(self):
        self.CHECKPOINT_DIR.mkdir(exist_ok=True)
        self.models: dict[str, HydraNetLSTM] = {}
        self.scalers: dict[str, dict] = {}

    def get_or_create(self, dam_id: str) -> HydraNetLSTM:
        if dam_id not in self.models:
            ckpt_path = self.CHECKPOINT_DIR / f"{dam_id}_lstm.pt"
            model = HydraNetLSTM()
            if ckpt_path.exists():
                state = torch.load(ckpt_path, map_location="cpu")
                model.load_state_dict(state["model"])
                self.scalers[dam_id] = state.get("scaler", {})
                print(f"[ModelManager] Loaded {dam_id} checkpoint")
            else:
                print(f"[ModelManager] New model for {dam_id}")
            model.eval()
            self.models[dam_id] = model
        return self.models[dam_id]

    def save(self, dam_id: str):
        model = self.models.get(dam_id)
        if model is None:
            return
        ckpt_path = self.CHECKPOINT_DIR / f"{dam_id}_lstm.pt"
        torch.save({
            "model":  model.state_dict(),
            "scaler": self.scalers.get(dam_id, {}),
            "config": {
                "input_size":  model.input_size,
                "hidden_size": model.hidden_size,
                "forecast_h":  model.forecast_h,
            }
        }, ckpt_path)
        print(f"[ModelManager] Saved {dam_id}")

    def predict(self, dam_id: str, sequence: np.ndarray) -> dict:
        model = self.get_or_create(dam_id)
        return model.predict(sequence)


# Singleton
model_manager = ModelManager()
