from __future__ import annotations

from typing import Any

import pandas as pd

try:
    from .model_loader import load_model_artifacts
except ImportError:  # pragma: no cover - allows direct script execution
    from model_loader import load_model_artifacts


def _coerce_numeric(value: Any, column_name: str) -> float:
    if value is None:
        raise ValueError(f"Feature '{column_name}' must not be null.")
    if isinstance(value, str) and not value.strip():
        raise ValueError(f"Feature '{column_name}' must not be empty.")
    try:
        return float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Feature '{column_name}' must be numeric.") from exc


def _prepare_features(features: dict[str, Any], expected_columns: tuple[str, ...], feature_stats: dict[str, dict[str, float]]) -> dict[str, float]:
    if not isinstance(features, dict):
        raise TypeError("Features must be provided as a dictionary.")

    validated_features: dict[str, float] = {}
    for column_name in expected_columns:
        if column_name in features:
            validated_features[column_name] = _coerce_numeric(features[column_name], column_name)
            continue

        stats = feature_stats.get(column_name, {})
        if "median" in stats:
            validated_features[column_name] = float(stats["median"])
            continue

        raise ValueError(f"Missing required feature '{column_name}'.")

    return validated_features


def _get_probability(model: Any, input_frame: pd.DataFrame) -> float:
    if hasattr(model, "predict_proba"):
        probabilities = model.predict_proba(input_frame)
        if probabilities.shape[1] < 2:
            return float(probabilities[0][0])
        return float(probabilities[0][1])

    if hasattr(model, "decision_function"):
        decision_score = float(model.decision_function(input_frame)[0])
        return 1.0 / (1.0 + pow(2.718281828459045, -decision_score))

    prediction = model.predict(input_frame)[0]
    return float(prediction)


def _build_explanation(validated_features: dict[str, float], feature_stats: dict[str, dict[str, float]], feature_importances: dict[str, float]) -> list[dict[str, float | str]]:
    drivers: list[dict[str, float | str]] = []
    for feature_name, feature_value in validated_features.items():
        stats = feature_stats.get(feature_name, {})
        median_value = float(stats.get("median", 0.0))
        spread = float(stats.get("std", 1.0) or 1.0)
        importance = float(feature_importances.get(feature_name, 0.0))
        impact_score = abs(feature_value - median_value) / spread * max(importance, 0.0001)
        drivers.append(
            {
                "feature": feature_name,
                "value": round(feature_value, 4),
                "median": round(median_value, 4),
                "importance": round(importance, 6),
                "impact_score": round(impact_score, 6),
            }
        )

    drivers.sort(key=lambda item: float(item["impact_score"]), reverse=True)
    return drivers[:3]


def _risk_band(probability: float) -> tuple[str, str]:
    if probability >= 0.67:
        return "high", "Poor"
    if probability >= 0.45:
        return "medium", "Average"
    return "low", "Good"


def predict_vendor(features: dict[str, Any]) -> dict[str, Any]:
    artifacts = load_model_artifacts()
    validated_features = _prepare_features(features, artifacts.feature_columns, artifacts.feature_stats)
    input_frame = pd.DataFrame([validated_features], columns=list(artifacts.feature_columns))

    positive_probability = _get_probability(artifacts.model, input_frame)
    threshold = float(artifacts.metadata.get("threshold", 0.5))
    positive_label = str(artifacts.metadata.get("positive_label", "hold"))
    negative_label = str(artifacts.metadata.get("negative_label", "stable"))
    prediction_label = positive_label if positive_probability >= threshold else negative_label
    risk_level, legacy_category = _risk_band(positive_probability)

    feature_importances = artifacts.metadata.get("feature_importances", {})
    if not isinstance(feature_importances, dict):
        feature_importances = {}

    explanation = _build_explanation(validated_features, artifacts.feature_stats, feature_importances)

    return {
        "prediction": legacy_category,
        "prediction_label": prediction_label,
        "target_name": artifacts.metadata.get("target_name", "hold_next_period"),
        "probability": round(positive_probability, 4),
        "threshold": threshold,
        "risk_level": risk_level,
        "category": legacy_category,
        "model_version": artifacts.metadata.get("model_version", "unknown"),
        "model_family": artifacts.metadata.get("model_family", type(artifacts.model).__name__),
        "explanation": explanation,
        "features_used": validated_features,
    }
