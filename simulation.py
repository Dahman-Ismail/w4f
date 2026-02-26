"""
simulation.py
Defines the Dam and MultiDamSystem classes.
Generates a synthetic dataset of dam states over 10,000 time steps.
"""

import numpy as np
import pandas as pd


class Dam:
    """Single dam with level, inflow, outflow, and rainfall."""
    def __init__(self, name, capacity=100.0, initial_level=50.0):
        self.name = name
        self.capacity = capacity          # maximum water level (%)
        self.level = initial_level        # current level (0-100%)
        self.inflow = 0.0                  # from upstream or rain
        self.outflow = 0.0                 # released downstream
        self.rainfall = 0.0                 # local rainfall (mm)
        self.rainfall_factor = 0.1          # conversion rainfall -> level increase

    def update(self, rainfall, inflow, outflow, transfer_in=0.0, transfer_out=0.0):
        """Update dam level based on hydrology equation."""
        self.rainfall = rainfall
        self.inflow = inflow
        self.outflow = outflow

        # level change = rainfall contribution + inflow - outflow + transfers
        delta = (self.rainfall * self.rainfall_factor) + self.inflow - self.outflow + transfer_in - transfer_out
        self.level = np.clip(self.level + delta, 0, self.capacity)
        return self.level


class MultiDamSystem:
    """System of three interconnected dams with water transfer capability."""
    def __init__(self):
        self.dams = [Dam(f"Dam_{i}") for i in range(1, 4)]
        self.time = 0

    def step(self, rainfalls, inflows, outflows, transfers=None):
        """
        Perform one simulation step for all dams.
        transfers: list of (from_dam_idx, to_dam_idx, amount) per dam? 
                  For simplicity we assume a global transfer matrix.
        """
        if transfers is None:
            transfers = []

        # Apply transfers: net transfer per dam
        net_transfer = [0.0, 0.0, 0.0]
        for from_idx, to_idx, amount in transfers:
            net_transfer[from_idx] -= amount
            net_transfer[to_idx] += amount

        # Update each dam
        for i, dam in enumerate(self.dams):
            dam.update(rainfalls[i], inflows[i], outflows[i],
                       transfer_in=max(0, net_transfer[i]),
                       transfer_out=-min(0, net_transfer[i]))

        self.time += 1
        return [dam.level for dam in self.dams]

    def get_state(self):
        """Return current levels of all dams."""
        return [dam.level for dam in self.dams]


def generate_dataset(steps=10000, seed=42):
    """
    Generate synthetic dataset with columns:
    time, rainfall_1, rainfall_2, rainfall_3,
    inflow_1, inflow_2, inflow_3,
    outflow_1, outflow_2, outflow_3,
    dam_level_1, dam_level_2, dam_level_3
    """
    np.random.seed(seed)
    system = MultiDamSystem()

    data = []
    for t in range(steps):
        # Random realistic values (rainfall 0-20 mm, inflow 0-5%, outflow 0-5%)
        rainfalls = np.random.uniform(0, 20, 3).tolist()
        inflows = np.random.uniform(0, 2, 3).tolist()
        outflows = np.random.uniform(0, 2, 3).tolist()

        # Occasionally perform a transfer (simulate operational decisions)
        transfers = []
        if np.random.rand() < 0.1:   # 10% chance of transfer
            from_idx, to_idx = np.random.choice(3, 2, replace=False)
            amount = np.random.uniform(0, 5)
            transfers.append((from_idx, to_idx, amount))

        levels = system.step(rainfalls, inflows, outflows, transfers)

        row = [t] + rainfalls + inflows + outflows + levels
        data.append(row)

    columns = (['time'] +
               [f'rainfall_{i}' for i in range(1,4)] +
               [f'inflow_{i}' for i in range(1,4)] +
               [f'outflow_{i}' for i in range(1,4)] +
               [f'dam_level_{i}' for i in range(1,4)])
    df = pd.DataFrame(data, columns=columns)
    return df


if __name__ == "__main__":
    # Example usage: generate and save dataset
    df = generate_dataset(10000)
    df.to_csv('dam_simulation.csv', index=False)
    print("Dataset generated and saved to dam_simulation.csv")