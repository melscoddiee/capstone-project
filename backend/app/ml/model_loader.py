from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
from sklearn.ensemble import RandomForestClassifier


MODEL_DIR = Path(__file__).resolve().parent / "model"
MODEL_PATH = MODEL_DIR / "vendor_model.pkl"
FEATURES_PATH = MODEL_DIR / "features.pkl"


@dataclass(frozen=True)
class ModelArtifacts:
    model: RandomForestClassifier
    feature_columns: tuple[str, ...]


def _load_pickle(file_path: Path) -> Any:
    if not file_path.exists():
        raise FileNotFoundError(f"Required model artifact was not found: {file_path}")
    return joblib.load(file_path)


@lru_cache(maxsize=1)
def load_model_artifacts() -> ModelArtifacts:
    model = _load_pickle(MODEL_PATH)
    raw_feature_columns = _load_pickle(FEATURES_PATH)

    if not isinstance(model, RandomForestClassifier):
        raise TypeError(
            f"Loaded model must be a RandomForestClassifier, got {type(model)!r}.",
        )

    if not isinstance(raw_feature_columns, (list, tuple)):
        raise ValueError("Feature columns artifact must be a list or tuple of column names.")

    feature_columns = tuple(str(column_name) for column_name in raw_feature_columns if str(column_name).strip())
    if not feature_columns:
        raise ValueError("Feature columns artifact is empty.")

    return ModelArtifacts(model=model, feature_columns=feature_columns)


def get_model() -> RandomForestClassifier:
    return load_model_artifacts().model


def get_feature_columns() -> tuple[str, ...]:
    return load_model_artifacts().feature_columns
