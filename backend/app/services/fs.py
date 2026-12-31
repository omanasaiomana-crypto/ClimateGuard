"""Infinite slope Factor of Safety (FS) physics engine (Context §8)."""
import math
from typing import Literal

import numpy as np

FsClass = Literal["Stable", "Marginal", "Failed"]


def factor_of_safety(
    slope_deg: float,
    sm_deep_pct: float,
    c: float = 5.0,
    c_root: float = 3.0,
    gamma: float = 19.0,
    gamma_w: float = 9.81,
    z: float = 1.5,
    phi_deg: float = 32.0,
) -> float:
    """Compute infinite-slope Factor of Safety.

    FS = (c + c_root + (gamma - m*gamma_w) * z * cos²β * tanφ) / (gamma * z * sinβ * cosβ)
    where β = slope_deg in radians, φ = phi_deg in radians, m = sm_deep_pct / 100 clipped 0..1.
    If slope_deg <= 0.5, returns 10.0 (near-horizontal plane).
    """
    if slope_deg <= 0.5:
        return 10.0

    beta = math.radians(slope_deg)
    phi = math.radians(phi_deg)
    m = float(np.clip(sm_deep_pct / 100.0, 0.0, 1.0))

    cos_b = math.cos(beta)
    sin_b = math.sin(beta)
    tan_phi = math.tan(phi)

    numerator = c + c_root + (gamma - m * gamma_w) * z * (cos_b**2) * tan_phi
    denominator = gamma * z * sin_b * cos_b

    return float(numerator / denominator)


def fs_class(fs: float) -> FsClass:
    """Classify Factor of Safety: <1 'Failed', 1..1.1 inclusive 'Marginal', >1.1 'Stable'."""
    if fs < 1.0:
        return "Failed"
    elif fs <= 1.1:
        return "Marginal"
    else:
        return "Stable"
