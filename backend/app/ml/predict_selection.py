from __future__ import annotations

from typing import Any

import pandas as pd

try:
    from .selection_model_loader import load_selection_model_artifacts
except ImportError:  # pragma: no cover
    from selection_model_loader import load_selection_model_artifacts


RECOMMENDATION_TO_STATUS = {
    "Preferred": "preferred",
    "Consider with caution": "consider_with_caution",
    "Not recommended": "not_recommended",
}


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
        raise TypeError("Selection features must be provided as a dictionary.")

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


def _get_probability_frame(model: Any, input_frame: pd.DataFrame) -> tuple[list[str], list[float]]:
    if hasattr(model, "predict_proba"):
        probabilities = model.predict_proba(input_frame)[0]
        raw_classes = getattr(model, "classes_", [])
        classes = [str(item) for item in raw_classes]
        return classes, [float(value) for value in probabilities]

    prediction = model.predict(input_frame)[0]
    return [str(prediction)], [1.0]


def _risk_signal(probabilities_by_label: dict[str, float]) -> tuple[float, str]:
    preferred_probability = float(probabilities_by_label.get("Preferred", 0.0))
    caution_probability = float(probabilities_by_label.get("Consider with caution", 0.0))
    not_recommended_probability = float(probabilities_by_label.get("Not recommended", 0.0))
    risk_probability = min(1.0, max(0.0, not_recommended_probability + caution_probability * 0.5 + (1.0 - preferred_probability) * 0.15))

    if risk_probability >= 0.67:
        return round(risk_probability, 4), "high"
    if risk_probability >= 0.45:
        return round(risk_probability, 4), "medium"
    return round(risk_probability, 4), "low"


def predict_vendor_selection(features: dict[str, Any]) -> dict[str, Any]:
    artifacts = load_selection_model_artifacts()
    validated_features = _prepare_features(features, artifacts.feature_columns, artifacts.feature_stats)
    input_frame = pd.DataFrame([validated_features], columns=list(artifacts.feature_columns))

    classes, probabilities = _get_probability_frame(artifacts.model, input_frame)
    probabilities_by_label = {label: round(float(probability), 6) for label, probability in zip(classes, probabilities, strict=True)}
    predicted_label = max(probabilities_by_label.items(), key=lambda item: item[1])[0]
    risk_probability, risk_label = _risk_signal(probabilities_by_label)

    return {
        "recommendation": predicted_label,
        "selection_status": RECOMMENDATION_TO_STATUS.get(predicted_label, "consider_with_caution"),
        "probabilities": probabilities_by_label,
        "risk_probability": risk_probability,
        "risk_label": risk_label,
        "model_version": artifacts.metadata.get("model_version", "unknown"),
        "model_family": artifacts.metadata.get("model_family", type(artifacts.model).__name__),
        "features_used": validated_features,
    }
