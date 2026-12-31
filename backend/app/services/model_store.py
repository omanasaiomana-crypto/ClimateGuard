"""Model store and inference service (Context §8)."""
from functools import lru_cache
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import joblib
import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from app.ml.train import DEFAULT_METRICS_PATH, DEFAULT_MODEL_PATH, train_and_save
from app.services.features import FEATURE_LABELS, MODEL_FEATURES

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def load_model(
    model_path: Optional[Path] = None,
    metrics_path: Optional[Path] = None,
) -> Pipeline:
    """Load trained model pipeline from disk, training automatically if missing."""
    if model_path is None:
        model_path = DEFAULT_MODEL_PATH
    if metrics_path is None:
        metrics_path = DEFAULT_METRICS_PATH

    if not model_path.exists() or not metrics_path.exists():
        logger.warning(f"Model file {model_path} not found. Training model automatically on startup...")
        train_and_save(model_path=model_path, metrics_path=metrics_path)

    return joblib.load(model_path)


def clear_model_cache():
    """Clear cached model instance."""
    load_model.cache_clear()


def get_model_metrics(metrics_path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    """Return model metrics JSON content if available."""
    if metrics_path is None:
        metrics_path = DEFAULT_METRICS_PATH

    if not metrics_path.exists():
        try:
            load_model()
        except Exception as e:
            logger.warning(f"Failed to auto-train model for metrics: {e}")
            return None

    if metrics_path.exists():
        try:
            with open(metrics_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.warning(f"Error reading metrics from {metrics_path}: {e}")
            return None
    return None


def predict_proba(
    feature_row: Union[Dict[str, Any], pd.Series],
    pipeline: Optional[Pipeline] = None,
) -> float:
    """Predict landslide probability P(landslide) from model features."""
    if pipeline is None:
        pipeline = load_model()

    if isinstance(feature_row, pd.Series):
        x = pd.DataFrame([feature_row[MODEL_FEATURES]], columns=MODEL_FEATURES)
    else:
        x = pd.DataFrame([[float(feature_row[feat]) for feat in MODEL_FEATURES]], columns=MODEL_FEATURES)

    probs = pipeline.predict_proba(x)
    return float(probs[0, 1])


def get_top_drivers(
    feature_row: Union[Dict[str, Any], pd.Series],
    pipeline: Optional[Pipeline] = None,
    top_n: int = 3,
) -> List[Dict[str, Any]]:
    """Compute top feature drivers based on standardized contribution (coef * z_score)."""
    if pipeline is None:
        pipeline = load_model()

    scaler = pipeline.named_steps["scaler"]
    classifier = pipeline.named_steps["classifier"]
    coefs = classifier.coef_[0]

    drivers = []
    for i, feat in enumerate(MODEL_FEATURES):
        val = float(feature_row[feat])
        mean = scaler.mean_[i]
        scale = scaler.scale_[i]
        std_val = (val - mean) / scale if scale != 0 else 0.0
        contrib = float(coefs[i] * std_val)

        template = FEATURE_LABELS.get(feat, f"{feat} {{v:.1f}}")
        try:
            label = template.format(v=val)
        except Exception:
            label = f"{feat} {val}"

        drivers.append({
            "feature": feat,
            "label": label,
            "contribution": round(contrib, 3),
        })

    # Sort descending by contribution (strongest positive drivers of risk)
    drivers.sort(key=lambda d: d["contribution"], reverse=True)
    return drivers[:top_n]
