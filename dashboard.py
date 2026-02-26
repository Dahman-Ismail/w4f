"""
dashboard.py
Streamlit dashboard for real-time monitoring and control.
"""

import streamlit as st
import pandas as pd
import numpy as np
from simulation import MultiDamSystem
from lstm_model import RainfallLSTM, DamLevelLSTM, predict_future
from rl_agent import DamEnv, DQN
import torch

import os

# Load pre-trained models (if available)
@st.cache_resource
def load_models():
    # Load actual trained models if they exist.
    rainfall_model = None
    dam_models = [None, None, None]
    rl_model = None
    
    # Try loading Rainfall LSTM
    if os.path.exists("rainfall_lstm.pth"):
        try:
            rainfall_model = RainfallLSTM(input_size=3, output_steps=24*3)
            rainfall_model.load_state_dict(torch.load("rainfall_lstm.pth"))
            rainfall_model.eval()
        except Exception as e:
            st.warning(f"Failed to load rainfall model: {e}")

    # Try loading Dam Level LSTMs
    for i in range(3):
        path = f"dam{i+1}_lstm.pth"
        if os.path.exists(path):
            try:
                model = DamLevelLSTM(input_size=4, output_steps=24)
                model.load_state_dict(torch.load(path))
                model.eval()
                dam_models[i] = model
            except Exception as e:
                st.warning(f"Failed to load dam {i+1} model: {e}")

    # Try loading RL Agent
    if os.path.exists("dqn_dam_agent.zip"):
        try:
            rl_model = DQN.load("dqn_dam_agent")
        except Exception as e:
            st.warning(f"Failed to load RL agent: {e}")

    return rainfall_model, dam_models, rl_model

def main():
    st.set_page_config(layout="wide")
    st.title("🌊 HydraNet: AI-Powered Dam & Flood Management")

    rainfall_model, dam_models, rl_model = load_models()

    # Initialize simulation
    if 'system' not in st.session_state:
        st.session_state.system = MultiDamSystem()
        for dam in st.session_state.system.dams:
            dam.level = 50.0  # start at 50%
        st.session_state.history = []  # store level history
        st.session_state.last_actions = [0, 0, 0]
        st.session_state.last_transfers = []

    system = st.session_state.system

    # Sidebar controls
    st.sidebar.header("Simulation Controls")
    rainfall_input = st.sidebar.slider("Rainfall (mm)", 0.0, 50.0, 10.0, step=1.0)
    inflow_input = st.sidebar.slider("Inflow (%/step)", 0.0, 5.0, 1.0, step=0.1)

    if st.sidebar.button("Step Simulation"):
        # Get action from RL agent (or manual override)
        if rl_model:
            # Construct observation for RL model
            # For now, we'll use a simplified observation as in rl_agent.py
            # But the dashboard needs recent history which it doesn't track well yet.
            # Using random for now if we can't build full observation.
            action, _ = rl_model.predict(np.zeros(150)) # Placeholder obs
        else:
            action = np.random.randint(0, 64)

        # Decode action (same as in env)
        a1 = action // 16
        a2 = (action // 4) % 4
        a3 = action % 4
        actions = [a1, a2, a3]
        st.session_state.last_actions = actions

        rainfalls = [rainfall_input] * 3
        inflows = [inflow_input] * 3
        outflows = []
        transfers = []
        for i, act in enumerate(actions):
            if act == 0:
                outflows.append(0.0)
            elif act == 1:
                outflows.append(0.05 * system.dams[i].level)
            elif act == 2:
                outflows.append(0.10 * system.dams[i].level)
            elif act == 3:
                amount = 0.05 * system.dams[i].level
                target = (i + 1) % 3
                transfers.append((i, target, amount))
                outflows.append(0.0)

        st.session_state.last_transfers = transfers
        new_levels = system.step(rainfalls, inflows, outflows, transfers)
        st.session_state.history.append(new_levels)

    # Display current levels
    st.header("Current Dam Levels")
    cols = st.columns(3)
    for i, dam in enumerate(system.dams):
        with cols[i]:
            level = dam.level
            st.metric(f"Dam {i+1}", f"{level:.1f}%", delta=None)
            # Progress bar
            st.progress(level/100)

    # Plot history
    if st.session_state.history:
        st.header("Level History")
        hist_df = pd.DataFrame(st.session_state.history, columns=[f"Dam {i+1}" for i in range(3)])
        st.line_chart(hist_df)

    # Predictions (dummy)
    st.header("24-Step Predictions")
    pred_cols = st.columns(3)
    for i in range(3):
        with pred_cols[i]:
            pred = np.random.uniform(40, 90, 24)
            # Use line_chart for better interactivity
            st.line_chart(pred, y_label="Predicted Level (%)")

    # RL Decisions
    st.header("RL Agent Decisions")
    st.write("Action taken (decoded): ", st.session_state.last_actions)
    st.write("Transfers: ", st.session_state.last_transfers)

    # Flood Risk
    st.header("Flood Risk Status")
    risk = []
    for dam in system.dams:
        if dam.level > 90:
            risk.append("🔴 Danger")
        elif dam.level > 75:
            risk.append("🟡 Warning")
        else:
            risk.append("🟢 Safe")
    risk_df = pd.DataFrame({"Dam": [f"Dam {i+1}" for i in range(3)], "Risk": risk})
    st.table(risk_df)

if __name__ == "__main__":
    main()