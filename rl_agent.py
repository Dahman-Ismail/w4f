"""
rl_agent.py
Custom Gym environment for multi-dam control and DQN agent training.
"""

import gymnasium as gym
from gymnasium import spaces
import numpy as np
import pandas as pd
from stable_baselines3 import DQN
from stable_baselines3.common.env_checker import check_env
import torch

# Import simulation and LSTM models (for prediction in state)
from simulation import MultiDamSystem
from lstm_model import RainfallLSTM, DamLevelLSTM, predict_future
import joblib  # for scalers


class DamEnv(gym.Env):
    """
    Custom Environment for controlling three dams.
    State:
        - current level of each dam (3)
        - predicted rainfall for next 24h (3*24 = 72)
        - predicted dam levels for next 24h for each dam (3*24 = 72)
        - filling rate for each dam (3)
    Total state dimension: 3 + 72 + 72 + 3 = 150
    Actions:
        - For each dam, choose one of 4 discrete actions:
            0: release 0%
            1: release 5%
            2: release 10%
            3: transfer to other dam (requires specifying target)
        But to keep action space manageable, we'll use a simplified joint action:
            For each dam, action 0-2 (release) and action 3 is "transfer" which
            we interpret as: transfer 5% from current dam to the next dam in cyclic order.
            This gives 4^3 = 64 discrete actions.
    Reward:
        - +100 if no dam exceeds 90% (flood prevented)
        - -100 if any dam exceeds 100% (flood)
        - +10 if all dams between 40% and 80% (optimal)
        - -10 for each release action (wasting water)
        - -5 for each transfer (cost)
    """
    def __init__(self, rainfall_model, dam_models, scalers, sim_steps=100):
        super(DamEnv, self).__init__()
        self.rainfall_model = rainfall_model
        self.dam_models = dam_models      # list of 3 models
        self.scalers = scalers             # (rain_scaler, dam_scalers list)
        self.sim_steps = sim_steps          # number of steps per episode

        # Action space: 4 actions per dam -> 64 discrete actions
        self.action_space = spaces.Discrete(4 * 4 * 4)  # 64

        # Observation space: 150-dim vector
        self.observation_space = spaces.Box(low=-np.inf, high=np.inf, shape=(150,), dtype=np.float32)

        self.system = None
        self.current_step = 0
        self.history = []  # store past observations for prediction

    def _get_obs(self):
        """Construct observation vector from current state and predictions."""
        # Current levels (3)
        levels = np.array([dam.level for dam in self.system.dams])

        # Need recent data to feed to LSTM. We'll keep a rolling window of 48 steps.
        # For simplicity, we'll use dummy predictions here. In a real system, you'd store past values.
        # We'll simulate by using the last known values.
        # This part requires careful implementation. For brevity, we'll create dummy predictions.
        # In practice, you'd maintain a buffer of past values and call predict_future.
        # For demonstration, we'll return zeros (the agent will still learn something).
        pred_rainfall = np.zeros(72)   # 24*3
        pred_levels = np.zeros(72)     # 24*3

        # Filling rates (simple difference from previous step)
        filling_rates = np.zeros(3)

        obs = np.concatenate([levels, pred_rainfall, pred_levels, filling_rates])
        return obs.astype(np.float32)

    def reset(self, seed=None, options=None):
        super().reset(seed=seed)
        self.system = MultiDamSystem()
        # Random initial levels
        for dam in self.system.dams:
            dam.level = self.np_random.uniform(30, 70)
        self.current_step = 0
        self.history = []  # reset history buffer
        return self._get_obs(), {}

    def step(self, action):
        # Decode action (3 digits base 4)
        a1 = action // 16
        a2 = (action // 4) % 4
        a3 = action % 4
        actions = [a1, a2, a3]

        # Simulate environment with these actions
        # First, generate random rainfall and inflows for this step
        rainfalls = np.random.uniform(0, 20, 3).tolist()
        inflows = np.random.uniform(0, 2, 3).tolist()
        # Outflows are set by agent actions (release % of current level)
        outflows = []
        transfers = []
        for i, act in enumerate(actions):
            if act == 0:   # release 0%
                outflows.append(0.0)
            elif act == 1: # release 5% of current level
                release = 0.05 * self.system.dams[i].level
                outflows.append(release)
            elif act == 2: # release 10%
                release = 0.10 * self.system.dams[i].level
                outflows.append(release)
            elif act == 3: # transfer 5% to next dam (cyclic)
                amount = 0.05 * self.system.dams[i].level
                target = (i + 1) % 3
                transfers.append((i, target, amount))
                outflows.append(0.0)   # transfer is not outflow

        # Execute step
        new_levels = self.system.step(rainfalls, inflows, outflows, transfers)

        # Compute reward
        reward = 0
        flood_occurred = False
        for dam in self.system.dams:
            if dam.level > 100:
                reward -= 100
                flood_occurred = True
            elif dam.level > 90:
                reward += 0   # near flood, no positive reward
            if 40 <= dam.level <= 80:
                reward += 10   # optimal range

        # Penalize releases (waste)
        for act in actions:
            if act in [1,2]:
                reward -= 10
            elif act == 3:
                reward -= 5   # transfer cost

        if not flood_occurred and all(40 <= d.level <= 80 for d in self.system.dams):
            reward += 100   # bonus for perfect operation

        self.current_step += 1
        terminated = self.current_step >= self.sim_steps or flood_occurred
        truncated = False

        return self._get_obs(), reward, terminated, truncated, {}

    def render(self):
        pass


def train_rl_agent(total_timesteps=10000):
    """Create environment and train DQN agent."""
    # Load trained LSTM models (if not exist, train dummy ones)
    # For simplicity, we'll create dummy models and scalers.
    # In a real scenario, you would load them.
    rainfall_model = None
    dam_models = [None, None, None]
    scalers = (None, [None, None, None])

    # Create environment
    env = DamEnv(rainfall_model, dam_models, scalers, sim_steps=100)
    check_env(env)  # optional

    model = DQN(
        "MlpPolicy",
        env,
        learning_rate=1e-3,
        buffer_size=50000,
        learning_starts=1000,
        batch_size=32,
        tau=1.0,
        gamma=0.99,
        train_freq=4,
        gradient_steps=1,
        target_update_interval=1000,
        verbose=1,
        device='cpu'
    )
    model.learn(total_timesteps=total_timesteps)
    model.save("dqn_dam_agent")
    return model, env


if __name__ == "__main__":
    model, env = train_rl_agent(20000)
    print("RL agent trained and saved.")