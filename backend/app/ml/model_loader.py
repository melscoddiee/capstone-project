from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib


MODEL_DIR = Path(__file__).resolve().parent / "model"
MODEL_PATH = MODEL_DIR / "vendor_model.pkl"
FEATURES_PATH = MODEL_DIR / "features.pkl"
METADATA_PATH = MODEL_DIR / "metadata.json"
REGISTRY_PATH = MODEL_DIR / "registry.json"
FEATURE_STATS_PATH = MODEL_DIR / "feature_stats.json"


@dataclass(frozen=True)
class ModelArtifacts:
    model: Any
    feature_columns: tuple[str, ...]
    metadata: dict[str, Any]
    registry: tuple[dict[str, Any], ...]
    feature_stats: dict[str, dict[str, float]]


def _load_pickle(file_path: Path) -> Any:
    if not file_path.exists():
        raise FileNotFoundError(f"Required model artifact was not found: {file_path}")
    return joblib.load(file_path)


def _load_json(file_path: Path, default: Any) -> Any:
    if not file_path.exists():
        return default
    return json.loads(file_path.read_text(encoding="utf-8"))


def _normalize_feature_columns(raw_feature_columns: Any) -> tuple[str, ...]:
    if not isinstance(raw_feature_columns, (list, tuple)):
        raise ValueError("Feature columns artifact must be a list or tuple of column names.")
    feature_columns = tuple(str(column_name) for column_name in raw_feature_columns if str(column_name).strip())
    if not feature_columns:
        raise ValueError("Feature columns artifact is empty.")
    return feature_columns


@lru_cache(maxsize=1)
def load_model_artifacts() -> ModelArtifacts:
    model = _load_pickle(MODEL_PATH)
    feature_columns = _normalize_feature_columns(_load_pickle(FEATURES_PATH))
    metadata = _load_json(METADATA_PATH, {})
    registry_rows = tuple(_load_json(REGISTRY_PATH, []))
    feature_stats = _load_json(FEATURE_STATS_PATH, {})

    if not isinstance(metadata, dict):
        raise ValueError("Model metadata artifact must be a JSON object.")
    if registry_rows and not isinstance(registry_rows, tuple):
        registry_rows = tuple(registry_rows)
    if not isinstance(feature_stats, dict):
        raise ValueError("Feature stats artifact must be a JSON object.")

    return ModelArtifacts(
        model=model,
        feature_columns=feature_columns,
        metadata=metadata,
        registry=registry_rows,
        feature_stats=feature_stats,
    )


def get_model() -> Any:
    return load_model_artifacts().model


def get_feature_columns() -> tuple[str, ...]:
    return load_model_artifacts().feature_columns


def get_model_metadata() -> dict[str, Any]:
    return load_model_artifacts().metadata
