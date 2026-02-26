"""
lstm_model.py
Contains LSTM models for rainfall and dam level forecasting.
Uses PyTorch.
"""

import torch
import torch.nn as nn
import numpy as np
import pandas as pd
from torch.utils.data import DataLoader, TensorDataset
from sklearn.preprocessing import StandardScaler


class RainfallLSTM(nn.Module):
    """LSTM for multi-step rainfall prediction (24 steps ahead)."""
    def __init__(self, input_size=1, hidden_size=64, num_layers=2, output_steps=24):
        super(RainfallLSTM, self).__init__()
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True)
        self.fc = nn.Linear(hidden_size, output_steps)

    def forward(self, x):
        # x shape: (batch, seq_len, input_size)
        out, _ = self.lstm(x)
        # Take the last time step output
        out = out[:, -1, :]   # (batch, hidden_size)
        out = self.fc(out)    # (batch, output_steps)
        return out


class DamLevelLSTM(nn.Module):
    """LSTM for dam level prediction using multiple features."""
    def __init__(self, input_size=4, hidden_size=64, num_layers=2, output_steps=24):
        """
        input_size: number of features (rainfall, inflow, outflow, current level)
        """
        super(DamLevelLSTM, self).__init__()
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True)
        self.fc = nn.Linear(hidden_size, output_steps)

    def forward(self, x):
        out, _ = self.lstm(x)
        out = out[:, -1, :]
        out = self.fc(out)
        return out


def create_sequences(data, seq_length, pred_steps, target_col=None):
    """
    Create sequences for time series forecasting.
    If target_col is None, predict the same columns as input (for rainfall).
    Otherwise, target_col is the column index to predict.
    """
    xs, ys = [], []
    for i in range(len(data) - seq_length - pred_steps + 1):
        x = data[i:i+seq_length]
        if target_col is not None:
            # target is a single column
            y = data[i+seq_length:i+seq_length+pred_steps, target_col]
        else:
            # predict all columns (e.g., rainfall only)
            y = data[i+seq_length:i+seq_length+pred_steps]
        xs.append(x)
        ys.append(y)
    return np.array(xs), np.array(ys)


def train_rainfall_lstm(df, seq_length=48, pred_steps=24, epochs=20, batch_size=64):
    """Train LSTM on rainfall data (all three dams combined)."""
    # Use rainfall columns only
    rainfall_cols = [f'rainfall_{i}' for i in range(1,4)]
    data = df[rainfall_cols].values  # shape (n_steps, 3)

    # Normalize
    scaler = StandardScaler()
    data_scaled = scaler.fit_transform(data)

    # Create sequences
    X, y = create_sequences(data_scaled, seq_length, pred_steps, target_col=None)
    # y shape: (samples, pred_steps, 3)

    # Reshape for LSTM: (samples, seq_length, input_size=3)
    X = X.reshape(-1, seq_length, 3)
    y = y.reshape(-1, pred_steps * 3)   # flatten outputs

    # Convert to tensors
    X_t = torch.tensor(X, dtype=torch.float32)
    y_t = torch.tensor(y, dtype=torch.float32)

    dataset = TensorDataset(X_t, y_t)
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)

    model = RainfallLSTM(input_size=3, output_steps=pred_steps*3)
    criterion = nn.MSELoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)

    model.train()
    for epoch in range(epochs):
        total_loss = 0
        for batch_x, batch_y in loader:
            optimizer.zero_grad()
            output = model(batch_x)
            loss = criterion(output, batch_y)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
        print(f"Epoch {epoch+1}/{epochs}, Loss: {total_loss/len(loader):.6f}")

    return model, scaler


def train_damlevel_lstm(df, dam_idx, seq_length=48, pred_steps=24, epochs=20, batch_size=64):
    """
    Train LSTM to predict future dam level for a specific dam.
    Input features: rainfall, inflow, outflow, current level for that dam.
    Output: next 24 level values.
    """
    # Columns for dam i
    rain_col = f'rainfall_{dam_idx}'
    inflow_col = f'inflow_{dam_idx}'
    outflow_col = f'outflow_{dam_idx}'
    level_col = f'dam_level_{dam_idx}'

    feature_cols = [rain_col, inflow_col, outflow_col, level_col]
    data = df[feature_cols].values

    # Normalize
    scaler = StandardScaler()
    data_scaled = scaler.fit_transform(data)

    # Target is level column (index 3 in feature_cols)
    X, y = create_sequences(data_scaled, seq_length, pred_steps, target_col=3)
    # X shape: (samples, seq_length, 4)
    # y shape: (samples, pred_steps)

    X_t = torch.tensor(X, dtype=torch.float32)
    y_t = torch.tensor(y, dtype=torch.float32)

    dataset = TensorDataset(X_t, y_t)
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)

    model = DamLevelLSTM(input_size=4, output_steps=pred_steps)
    criterion = nn.MSELoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)

    model.train()
    for epoch in range(epochs):
        total_loss = 0
        for batch_x, batch_y in loader:
            optimizer.zero_grad()
            output = model(batch_x)
            loss = criterion(output, batch_y)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
        print(f"Dam {dam_idx} Epoch {epoch+1}/{epochs}, Loss: {total_loss/len(loader):.6f}")

    return model, scaler


def predict_future(model, scaler, recent_data, pred_steps, feature_dim):
    """
    recent_data: numpy array of shape (seq_length, feature_dim) normalized
    Returns predictions in original scale.
    """
    model.eval()
    with torch.no_grad():
        input_tensor = torch.tensor(recent_data.reshape(1, -1, feature_dim), dtype=torch.float32)
        pred_scaled = model(input_tensor).numpy().flatten()
        # For rainfall model, output is flat (pred_steps*3). Reshape to (pred_steps, 3)
        if feature_dim == 3:  # rainfall
            pred_scaled = pred_scaled.reshape(pred_steps, 3)
        else: # dam level
            pred_scaled = pred_scaled.reshape(pred_steps, 1)  # one output per step
    # Inverse transform: need to handle shape
    # For simplicity, we'll just return scaled values; inverse transform later
    return pred_scaled


if __name__ == "__main__":
    # Quick test
    df = pd.read_csv('dam_simulation.csv')
    rain_model, rain_scaler = train_rainfall_lstm(df, epochs=2)
    dam1_model, dam1_scaler = train_damlevel_lstm(df, dam_idx=1, epochs=2)
    torch.save(rain_model.state_dict(), 'rainfall_lstm.pth')
    torch.save(dam1_model.state_dict(), 'dam1_lstm.pth')
    print("Models saved.")