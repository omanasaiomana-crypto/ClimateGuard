"""Model training pipeline for landslide prediction (Context §8)."""
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Dict, Optional

import joblib
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import auc, precision_recall_curve, precision_score, recall_score, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.config import get_settings
from app.services.features import MODEL_FEATURES, features_for_all

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_MODEL_PATH = BACKEND_DIR / "models" / "landslide_model.joblib"
DEFAULT_METRICS_PATH = BACKEND_DIR / "models" / "metrics.json"


def train_and_save(
    model_path: Optional[Path] = None,
    metrics_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Train logistic regression pipeline on features and save model and metrics."""
    if model_path is None:
        model_path = DEFAULT_MODEL_PATH
    if metrics_path is None:
        metrics_path = DEFAULT_METRICS_PATH

    model_path.parent.mkdir(parents=True, exist_ok=True)
    metrics_path.parent.mkdir(parents=True, exist_ok=True)

    all_features = features_for_all()
    df = pd.concat(all_features.values(), ignore_index=True)

    # Time split: train < 2024-08-10 <= test
    train_mask = df["date"] < "2024-08-10"
    test_mask = df["date"] >= "2024-08-10"

    X_train = df.loc[train_mask, MODEL_FEATURES]
    y_train = df.loc[train_mask, "landslide"].astype(int)
    X_test = df.loc[test_mask, MODEL_FEATURES]
    y_test = df.loc[test_mask, "landslide"].astype(int)

    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("classifier", LogisticRegression(class_weight="balanced", max_iter=2000, random_state=42)),
    ])

    pipeline.fit(X_train, y_train)

    y_pred_proba = pipeline.predict_proba(X_test)[:, 1]
    roc_auc = float(roc_auc_score(y_test, y_pred_proba))

    prec_curve, rec_curve, _ = precision_recall_curve(y_test, y_pred_proba)
    pr_auc = float(auc(rec_curve, prec_curve))

    y_pred_05 = (y_pred_proba >= 0.5).astype(int)
    precision_at_05 = float(precision_score(y_test, y_pred_05, zero_division=0))
    recall_at_05 = float(recall_score(y_test, y_pred_05, zero_division=0))

    coefs = pipeline.named_steps["classifier"].coef_[0]
    coefficients = {feat: float(c) for feat, c in zip(MODEL_FEATURES, coefs)}

    trained_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    metrics: Dict[str, Any] = {
        "trained_at": trained_at,
        "n_train": len(X_train),
        "n_test": len(X_test),
        "positives_train": int(y_train.sum()),
        "positives_test": int(y_test.sum()),
        "pr_auc": round(pr_auc, 4),
        "roc_auc": round(roc_auc, 4),
        "precision_at_05": round(precision_at_05, 4),
        "recall_at_05": round(recall_at_05, 4),
        "features": MODEL_FEATURES,
        "coefficients": {k: round(v, 4) for k, v in coefficients.items()},
        "note": "Trained on simulated data",
    }

    joblib.dump(pipeline, model_path)
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return metrics


def main():
    print("Training landslide risk model...")
    metrics = train_and_save()
    print("Model training complete.")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
