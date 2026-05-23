from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.metrics import accuracy_score, classification_report, f1_score, precision_score, recall_score

try:
    from xgboost import XGBClassifier  # type: ignore
except Exception:  # pragma: no cover
    XGBClassifier = None


SCRIPT_DIR = Path(__file__).resolve().parent
MODEL_DIR = SCRIPT_DIR / "selection_model"
DEFAULT_SELECTION_DATASET = SCRIPT_DIR.parent.parent / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_selection_assessment.csv"

FEATURE_COLUMNS = [
    "qualification_code",
    "required_docs_uploaded_count",
    "required_docs_verified_count",
    "legal_compliance_score",
    "logistics_capability_score",
    "cost_competitiveness_score",
    "service_fit_score",
    "experience_reference_score",
    "responsiveness_score",
    "ahp_selection_score",
]

QUALIFICATION_ENCODING = {
    "not_qualified": 0,
    "qualified_with_note": 1,
    "qualified": 2,
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train vendor selection recommendation model.")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_SELECTION_DATASET)
    parser.add_argument("--output-dir", type=Path, default=MODEL_DIR)
    parser.add_argument("--target-column", default="final_recommendation")
    return parser.parse_args()


def load_dataset(dataset_path: Path, target_column: str) -> pd.DataFrame:
    if not dataset_path.exists():
        raise FileNotFoundError(f"Selection dataset not found: {dataset_path}")

    data_frame = pd.read_csv(dataset_path)
    if target_column not in data_frame.columns:
        raise ValueError(f"Target column '{target_column}' not found in selection dataset.")

    data_frame = data_frame.copy()
    data_frame["assessment_date"] = pd.to_datetime(data_frame["assessment_date"], errors="coerce")
    data_frame["qualification_code"] = data_frame["qualification_status"].map(QUALIFICATION_ENCODING).fillna(0).astype(int)
    return data_frame.sort_values(["assessment_date", "vendor_id"]).reset_index(drop=True)


def build_splits(data_frame: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    if len(data_frame) < 50:
        raise ValueError("Selection dataset needs at least 50 rows for a stable split.")

    train_cutoff = max(1, int(len(data_frame) * 0.7))
    validation_cutoff = max(train_cutoff + 1, int(len(data_frame) * 0.85))
    validation_cutoff = min(validation_cutoff, len(data_frame) - 1)

    train_df = data_frame.iloc[:train_cutoff].copy()
    validation_df = data_frame.iloc[train_cutoff:validation_cutoff].copy()
    test_df = data_frame.iloc[validation_cutoff:].copy()

    if train_df.empty or validation_df.empty or test_df.empty:
        raise ValueError("Failed to create non-empty selection train/validation/test splits.")

    return train_df, validation_df, test_df


def prepare_matrices(data_frame: pd.DataFrame, target_column: str) -> tuple[pd.DataFrame, pd.Series]:
    x_frame = data_frame[FEATURE_COLUMNS].apply(pd.to_numeric, errors="coerce")
    y_series = data_frame[target_column].astype(str)
    return x_frame, y_series


def fit_imputer(x_train: pd.DataFrame, *other_frames: pd.DataFrame) -> tuple[pd.DataFrame, ...]:
    imputer = SimpleImputer(strategy="median")
    transformed_frames = [pd.DataFrame(imputer.fit_transform(x_train), columns=x_train.columns)]
    for frame in other_frames:
        transformed_frames.append(pd.DataFrame(imputer.transform(frame), columns=frame.columns))
    transformed_frames.append(pd.DataFrame([imputer.statistics_], columns=x_train.columns))
    return tuple(transformed_frames)


def build_random_forest() -> RandomForestClassifier:
    return RandomForestClassifier(
        n_estimators=400,
        max_depth=10,
        min_samples_split=6,
        min_samples_leaf=2,
        class_weight="balanced_subsample",
        random_state=42,
    )


def build_challenger() -> tuple[Any, str]:
    if XGBClassifier is not None:
        return (
            XGBClassifier(
                n_estimators=260,
                max_depth=4,
                learning_rate=0.06,
                subsample=0.9,
                colsample_bytree=0.9,
                reg_lambda=1.0,
                objective="multi:softprob",
                eval_metric="mlogloss",
                random_state=42,
            ),
            "XGBoostSelection",
        )

    return (
        HistGradientBoostingClassifier(
            learning_rate=0.06,
            max_depth=4,
            max_iter=220,
            random_state=42,
        ),
        "HistGradientBoostingSelection",
    )


def evaluate_model(model: Any, x_test: pd.DataFrame, y_test: pd.Series) -> dict[str, float]:
    predictions = model.predict(x_test)
    return {
        "accuracy": round(float(accuracy_score(y_test, predictions)), 4),
        "precision_macro": round(float(precision_score(y_test, predictions, average="macro", zero_division=0)), 4),
        "recall_macro": round(float(recall_score(y_test, predictions, average="macro", zero_division=0)), 4),
        "f1_macro": round(float(f1_score(y_test, predictions, average="macro", zero_division=0)), 4),
        "f1_weighted": round(float(f1_score(y_test, predictions, average="weighted", zero_division=0)), 4),
    }


def extract_feature_importances(model: Any, x_reference: pd.DataFrame, y_reference: pd.Series) -> dict[str, float]:
    if hasattr(model, "feature_importances_"):
        raw_values = list(getattr(model, "feature_importances_"))
        return {
            feature_name: round(float(raw_value), 8)
            for feature_name, raw_value in zip(x_reference.columns, raw_values, strict=True)
        }

    try:
        importance = permutation_importance(
            model,
            x_reference,
            y_reference,
            n_repeats=10,
            random_state=42,
            scoring="f1_weighted",
        )
        return {
            feature_name: round(float(raw_value), 8)
            for feature_name, raw_value in zip(x_reference.columns, importance.importances_mean, strict=True)
        }
    except Exception:
        return {feature_name: 0.0 for feature_name in x_reference.columns}


def choose_champion(results: dict[str, dict[str, Any]]) -> str:
    ranked = sorted(
        results.items(),
        key=lambda item: (
            float(item[1]["metrics"]["f1_macro"]),
            float(item[1]["metrics"]["accuracy"]),
            float(item[1]["metrics"]["recall_macro"]),
        ),
        reverse=True,
    )
    return ranked[0][0]


def save_artifacts(
    *,
    champion_name: str,
    result_map: dict[str, dict[str, Any]],
    output_dir: Path,
    train_rows: int,
    validation_rows: int,
    test_rows: int,
) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    champion = result_map[champion_name]
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    model_version = f"{champion['family'].lower()}_selection_{timestamp}"

    metadata = {
        "model_version": model_version,
        "model_family": champion["family"],
        "target_name": "final_recommendation",
        "classes": champion["classes"],
        "feature_importances": champion["feature_importances"],
        "metrics": champion["metrics"],
        "train_rows": train_rows,
        "validation_rows": validation_rows,
        "test_rows": test_rows,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
    registry = []
    for name, payload in result_map.items():
        registry.append(
            {
                "model_name": name,
                "model_family": payload["family"],
                "target_name": "final_recommendation",
                "is_active": name == champion_name,
                "metrics": payload["metrics"],
            }
        )

    joblib.dump(champion["model"], output_dir / "vendor_selection_model.pkl")
    joblib.dump(FEATURE_COLUMNS, output_dir / "selection_features.pkl")
    (output_dir / "selection_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    (output_dir / "selection_registry.json").write_text(json.dumps(registry, indent=2), encoding="utf-8")
    (output_dir / "selection_feature_stats.json").write_text(json.dumps(champion["feature_stats"], indent=2), encoding="utf-8")
    (output_dir / "selection_training_summary.json").write_text(
        json.dumps(
            {
                "champion": champion_name,
                "target_name": "final_recommendation",
                "results": {
                    name: {
                        "family": payload["family"],
                        "metrics": payload["metrics"],
                        "classification_report": payload["classification_report"],
                    }
                    for name, payload in result_map.items()
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )


def main() -> None:
    args = parse_args()
    dataset = load_dataset(args.dataset, args.target_column)
    train_df, validation_df, test_df = build_splits(dataset)

    x_train, y_train = prepare_matrices(train_df, args.target_column)
    x_validation, y_validation = prepare_matrices(validation_df, args.target_column)
    x_test, y_test = prepare_matrices(test_df, args.target_column)
    x_train_imputed, x_validation_imputed, x_test_imputed, imputer_stats = fit_imputer(x_train, x_validation, x_test)

    feature_stats = {
        column_name: {
            "median": round(float(imputer_stats.iloc[0][column_name]), 6),
            "mean": round(float(x_train_imputed[column_name].mean()), 6),
            "std": round(float(x_train_imputed[column_name].std() or 1.0), 6),
        }
        for column_name in x_train_imputed.columns
    }

    rf_model = build_random_forest().fit(x_train_imputed, y_train)
    challenger_model, challenger_name = build_challenger()
    challenger_model.fit(pd.concat([x_train_imputed, x_validation_imputed], ignore_index=True), pd.concat([y_train, y_validation], ignore_index=True))

    models = {
        "random_forest": ("RandomForestSelection", rf_model),
        "challenger": (challenger_name, challenger_model),
    }

    results: dict[str, dict[str, Any]] = {}
    for model_name, (family, model) in models.items():
        metrics = evaluate_model(model, x_test_imputed, y_test)
        predictions = model.predict(x_test_imputed)
        results[model_name] = {
            "family": family,
            "model": model,
            "metrics": metrics,
            "feature_importances": extract_feature_importances(model, x_test_imputed, y_test),
            "feature_stats": feature_stats,
            "classes": [str(value) for value in getattr(model, "classes_", sorted(y_train.unique().tolist()))],
            "classification_report": classification_report(y_test, predictions, output_dict=True, zero_division=0),
        }

    champion_name = choose_champion(results)
    save_artifacts(
        champion_name=champion_name,
        result_map=results,
        output_dir=args.output_dir,
        train_rows=len(train_df),
        validation_rows=len(validation_df),
        test_rows=len(test_df),
    )

    champion = results[champion_name]
    print(
        json.dumps(
            {
                "champion": champion_name,
                "family": champion["family"],
                "metrics": champion["metrics"],
                "output_dir": str(args.output_dir),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
