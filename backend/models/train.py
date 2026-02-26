"""
HydraNet LSTM Training Script
==============================
Generates synthetic dam sensor data and trains the LSTM model.

Usage:
    python train.py --dam_id D1 --epochs 150 --batch_size 32
    python train.py --all            # train all 8 dams
"""

import argparse
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader, random_split
from sklearn.preprocessing import MinMaxScaler
from pathlib import Path
import json
import time
import sys
sys.path.insert(0, str(Path(__file__).parent.parent))

from models.lstm_model import HydraNetLSTM, model_manager


# ──────────────────────────────────────────────
#  SYNTHETIC DATA GENERATOR
# ──────────────────────────────────────────────

DAM_PROFILES = {
    "D1": {"base_fill": 72, "base_flow_in": 480, "rainfall_bias": 18, "seasonal_amp": 15},
    "D2": {"base_fill": 65, "base_flow_in": 620, "rainfall_bias": 14, "seasonal_amp": 18},
    "D3": {"base_fill": 45, "base_flow_in": 280, "rainfall_bias": 10, "seasonal_amp": 10},
    "D4": {"base_fill": 50, "base_flow_in": 190, "rainfall_bias": 8,  "seasonal_amp": 8 },
    "D5": {"base_fill": 40, "base_flow_in": 210, "rainfall_bias": 6,  "seasonal_amp": 7 },
    "D6": {"base_fill": 68, "base_flow_in": 380, "rainfall_bias": 16, "seasonal_amp": 14},
    "D7": {"base_fill": 62, "base_flow_in": 290, "rainfall_bias": 12, "seasonal_amp": 12},
    "D8": {"base_fill": 30, "base_flow_in": 95,  "rainfall_bias": 5,  "seasonal_amp": 5 },
}


def generate_dam_data(dam_id: str, n_hours: int = 8760) -> pd.DataFrame:
    """
    Generate n_hours of realistic synthetic dam sensor data.
    Features: water_level, flow_in, flow_out, rainfall, pressure, temp, seismic
    """
    np.random.seed(abs(hash(dam_id)) % (2**31))
    p = DAM_PROFILES.get(dam_id, DAM_PROFILES["D1"])

    t = np.arange(n_hours)

    # ── Seasonal + daily cycles
    daily    = np.sin(2 * np.pi * t / 24)
    seasonal = np.sin(2 * np.pi * t / 8760) * p["seasonal_amp"]
    trend    = np.cumsum(np.random.randn(n_hours) * 0.02)

    # ── Rainfall events (Poisson arrivals)
    rain = np.zeros(n_hours)
    event_starts = np.where(np.random.rand(n_hours) < 0.005)[0]
    for s in event_starts:
        duration = np.random.randint(6, 48)
        intensity = np.random.exponential(p["rainfall_bias"])
        # Fix: ensure duration doesn't exceed array bounds
        actual_duration = min(duration, n_hours - s)
        if actual_duration > 0:
            rain[s : s + actual_duration] += (
                intensity * np.exp(-np.linspace(0, 3, duration))[:actual_duration]
            )

    # ── Water level (integrates inflow - outflow)
    water_level = np.zeros(n_hours)
    water_level[0] = p["base_fill"]
    for i in range(1, n_hours):
        inflow_effect  = rain[i] * 0.08 + np.random.randn() * 0.1
        outflow_effect = 0.05 if water_level[i-1] > 80 else 0.02
        seasonal_eff   = seasonal[i] * 0.01
        water_level[i] = np.clip(
            water_level[i-1] + inflow_effect - outflow_effect + seasonal_eff + trend[i]*0.001,
            10, 99
        )

    # ── Flow rates
    flow_in  = np.clip(p["base_flow_in"] + rain * 5 + daily * 20 + np.random.randn(n_hours) * 30, 50, 2000)
    flow_out = np.clip(flow_in * 0.6 + np.where(water_level > 85, 200, 0) + np.random.randn(n_hours) * 15, 0, 1500)

    # ── Pressure (correlates with fill)
    pressure = np.clip(1.2 + water_level * 0.025 + np.random.randn(n_hours) * 0.05, 0.8, 4.5)

    # ── Temperature (seasonal)
    temp = 15 + 10 * np.sin(2 * np.pi * t / 8760 - np.pi/2) + np.random.randn(n_hours) * 1.5

    # ── Seismic (mostly near-zero with occasional spikes)
    seismic = np.abs(np.random.randn(n_hours) * 0.05)
    spike_idx = np.where(np.random.rand(n_hours) < 0.002)[0]
    seismic[spike_idx] += np.random.exponential(0.4, len(spike_idx))

    df = pd.DataFrame({
        "water_level": water_level,
        "flow_in":     flow_in,
        "flow_out":    flow_out,
        "rainfall":    rain,
        "pressure":    pressure,
        "temperature": temp,
        "seismic":     seismic,
    })

    # ── Target: water level 24h ahead
    df["target"] = df["water_level"].shift(-24)
    df = df.dropna()

    return df


# ──────────────────────────────────────────────
#  DATASET
# ──────────────────────────────────────────────

class DamSequenceDataset(Dataset):
    """Sliding window dataset for dam time series."""

    FEATURES = ["water_level", "flow_in", "flow_out", "rainfall", "pressure", "temperature", "seismic"]

    def __init__(self, df: pd.DataFrame, lookback: int = 48, forecast_h: int = 24, scaler=None):
        self.lookback   = lookback
        self.forecast_h = forecast_h

        X_raw = df[self.FEATURES].values.astype(np.float32)
        y_raw = df["water_level"].values.astype(np.float32)

        # Fit or apply scaler
        if scaler is None:
            self.scaler = MinMaxScaler()
            X_raw = self.scaler.fit_transform(X_raw)
        else:
            self.scaler = scaler
            X_raw = scaler.transform(X_raw)

        self.X = X_raw
        self.y = y_raw      # targets stay in original scale (%)

        self.n_samples = len(X_raw) - lookback - forecast_h + 1

    def __len__(self):
        return max(0, self.n_samples)

    def __getitem__(self, idx):
        x = self.X[idx : idx + self.lookback]                      # (48, 7)
        y = self.y[idx + self.lookback : idx + self.lookback + self.forecast_h]  # (24,)
        return torch.FloatTensor(x), torch.FloatTensor(y)


# ──────────────────────────────────────────────
#  LOSS  (combined MAE + MSE + uncertainty)
# ──────────────────────────────────────────────

class NLLLoss(nn.Module):
    """Gaussian negative log-likelihood for uncertainty estimation."""

    def forward(self, pred, var, target):
        loss_mae = nn.L1Loss()(pred, target)
        loss_mse = nn.MSELoss()(pred, target)
        nll = 0.5 * (torch.log(var + 1e-8) + (target - pred) ** 2 / (var + 1e-8)).mean()
        return loss_mae + 0.5 * loss_mse + 0.1 * nll


# ──────────────────────────────────────────────
#  TRAINER
# ──────────────────────────────────────────────

def train_dam(dam_id: str, epochs: int = 120, batch_size: int = 32, lr: float = 1e-3, verbose: bool = True):
    print(f"\n{'='*55}")
    print(f"  Training HydraNet-LSTM for dam {dam_id}")
    print(f"{'='*55}")

    # ── Generate data
    df = generate_dam_data(dam_id, n_hours=8760)
    print(f"  Dataset: {len(df)} samples")

    dataset = DamSequenceDataset(df, lookback=48, forecast_h=24)
    n_val   = int(len(dataset) * 0.15)
    n_test  = int(len(dataset) * 0.10)
    n_train = len(dataset) - n_val - n_test

    train_ds, val_ds, test_ds = random_split(dataset, [n_train, n_val, n_test])
    train_dl = DataLoader(train_ds, batch_size=batch_size, shuffle=True,  num_workers=0)
    val_dl   = DataLoader(val_ds,   batch_size=batch_size, shuffle=False, num_workers=0)
    test_dl  = DataLoader(test_ds,  batch_size=batch_size, shuffle=False, num_workers=0)

    # ── Model
    model = HydraNetLSTM(input_size=7, hidden_size=128, num_layers=2, lookback=48, forecast_h=24, dropout=0.2)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    criterion = NLLLoss()

    best_val_loss = float("inf")
    best_state    = None
    history       = {"train": [], "val": []}

    for epoch in range(1, epochs + 1):
        # ── Train
        model.train()
        train_loss = 0.0
        for xb, yb in train_dl:
            optimizer.zero_grad()
            pred, var, _ = model(xb)
            loss = criterion(pred, var, yb)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            train_loss += loss.item()
        train_loss /= len(train_dl)

        # ── Validate
        model.eval()
        val_loss = 0.0
        with torch.no_grad():
            for xb, yb in val_dl:
                pred, var, _ = model(xb)
                val_loss += criterion(pred, var, yb).item()
        val_loss /= len(val_dl)

        scheduler.step()
        history["train"].append(round(train_loss, 5))
        history["val"].append(round(val_loss, 5))

        if val_loss < best_val_loss:
            best_val_loss = val_loss
            best_state    = {k: v.clone() for k, v in model.state_dict().items()}

        if verbose and (epoch % 10 == 0 or epoch == 1):
            print(f"  Epoch {epoch:3d}/{epochs} | Train: {train_loss:.4f} | Val: {val_loss:.4f} | LR: {scheduler.get_last_lr()[0]:.6f}")

    # ── Restore best
    model.load_state_dict(best_state)

    # ── Test metrics
    model.eval()
    all_pred, all_true = [], []
    with torch.no_grad():
        for xb, yb in test_dl:
            pred, _, _ = model(xb)
            all_pred.append(pred.numpy())
            all_true.append(yb.numpy())
    all_pred = np.concatenate(all_pred)
    all_true = np.concatenate(all_true)

    mae  = np.mean(np.abs(all_pred - all_true))
    rmse = np.sqrt(np.mean((all_pred - all_true) ** 2))
    ss_res = np.sum((all_true - all_pred) ** 2)
    ss_tot = np.sum((all_true - np.mean(all_true)) ** 2)
    r2   = 1 - ss_res / (ss_tot + 1e-8)

    print(f"\n  ── Test Results ──────────────────────")
    print(f"  MAE  : {mae:.3f}%")
    print(f"  RMSE : {rmse:.3f}%")
    print(f"  R²   : {r2:.4f}")
    print(f"  Best Val Loss: {best_val_loss:.5f}")

    # ── Save
    ckpt_dir = Path(__file__).parent / "checkpoints"
    ckpt_dir.mkdir(exist_ok=True)
    torch.save({
        "model":   best_state,
        "scaler":  {
            "scale_":      dataset.scaler.scale_.tolist(),
            "data_min_":   dataset.scaler.data_min_.tolist(),
            "data_max_":   dataset.scaler.data_max_.tolist(),
        },
        "metrics": {"mae": mae, "rmse": rmse, "r2": r2, "val_loss": best_val_loss},
        "history": history,
        "config":  {"input_size": 7, "hidden_size": 128, "forecast_h": 24, "lookback": 48},
    }, ckpt_dir / f"{dam_id}_lstm.pt")

    print(f"  ✓ Saved: checkpoints/{dam_id}_lstm.pt")
    return {"dam_id": dam_id, "mae": mae, "rmse": rmse, "r2": r2}


# ──────────────────────────────────────────────
#  ENTRY POINT
# ──────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train HydraNet LSTM")
    parser.add_argument("--dam_id", type=str, default="D1", help="Dam ID to train")
    parser.add_argument("--all",    action="store_true",    help="Train all dams")
    parser.add_argument("--epochs", type=int, default=120)
    parser.add_argument("--batch",  type=int, default=32)
    parser.add_argument("--lr",     type=float, default=1e-3)
    parser.add_argument("--skip-if-exists", action="store_true", help="Skip training if model checkpoint already exists")
    args = parser.parse_args()

    start = time.time()
    results = []

    ckpt_dir = Path(__file__).parent / "checkpoints"

    def should_train(dam_id: str) -> bool:
        if not args.skip_if_exists:
            return True
        ckpt_path = ckpt_dir / f"{dam_id}_lstm.pt"
        if ckpt_path.exists():
            print(f"  ⏭️  Skipping {dam_id} (checkpoint already exists)")
            return False
        return True

    if args.all:
        for did in DAM_PROFILES:
            if should_train(did):
                r = train_dam(did, epochs=args.epochs, batch_size=args.batch, lr=args.lr)
                results.append(r)
    else:
        if should_train(args.dam_id):
            r = train_dam(args.dam_id, epochs=args.epochs, batch_size=args.batch, lr=args.lr)
            results.append(r)

    if results:
        print(f"\n{'='*55}")
        print(f"  Training complete in {(time.time()-start)/60:.1f} min")
        print(f"  Results:")
        for r in results:
            print(f"    {r['dam_id']:4s} | MAE={r['mae']:.2f}%  RMSE={r['rmse']:.2f}%  R²={r['r2']:.4f}")
    else:
        print("\n✅ All models up to date.")
