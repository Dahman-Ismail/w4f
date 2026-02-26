"""
dashboard.py
Streamlit dashboard for real-time monitoring and control.
"""

import streamlit as st
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
from simulation import MultiDamSystem
from lstm_model import RainfallLSTM, DamLevelLSTM, predict_future
from rl_agent import DamEnv, DQN
import torch

# Load pre-trained models (if available)
@st.cache_resource
def load_models():
    # In production, load actual trained models.
    # Here we return placeholders.
    rainfall_model = None
    dam_models = [None, None, None]
    rl_model = None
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

    system = st.session_state.system

    # Sidebar controls
    st.sidebar.header("Simulation Controls")
    rainfall_input = st.sidebar.slider("Rainfall (mm)", 0.0, 50.0, 10.0, step=1.0)
    inflow_input = st.sidebar.slider("Inflow (%/step)", 0.0, 5.0, 1.0, step=0.1)

    if st.sidebar.button("Step Simulation"):
        # Get action from RL agent (or manual override)
        # For demo, we use a random action
        action = np.random.randint(0, 64)
        # Decode action (same as in env)
        a1 = action // 16
        a2 = (action // 4) % 4
        a3 = action % 4
        actions = [a1, a2, a3]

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
            fig, ax = plt.subplots()
            ax.plot(pred)
            ax.set_title(f"Dam {i+1} Predicted Level")
            ax.set_ylim(0,100)
            st.pyplot(fig)

    # RL Decisions
    st.header("RL Agent Decisions")
    st.write("Action taken (decoded): ", actions)
    st.write("Transfers: ", transfers)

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