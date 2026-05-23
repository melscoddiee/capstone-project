from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.metrics import average_precision_score, brier_score_loss, f1_score, precision_score, recall_score

try:
    from xgboost import XGBClassifier  # type: ignore
except Exception:  # pragma: no cover
    XGBClassifier = None


SCRIPT_DIR = Path(__file__).resolve().parent
MODEL_DIR = SCRIPT_DIR / "model"
DEFAULT_FEATURE_TABLE = SCRIPT_DIR.parent.parent / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_feature_table.csv"
DEFAULT_OUTCOME_TABLE = SCRIPT_DIR.parent.parent / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_outcomes.csv"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train production-style vendor risk models.")
    parser.add_argument("--feature-table", type=Path, default=DEFAULT_FEATURE_TABLE)
    parser.add_argument("--outcomes", type=Path, default=DEFAULT_OUTCOME_TABLE)
    parser.add_argument("--target-column", default="hold_next_period")
    parser.add_argument("--output-dir", type=Path, default=MODEL_DIR)
    return parser.parse_args()


def load_joined_dataset(feature_table: Path, outcomes_path: Path, target_column: str) -> tuple[pd.DataFrame, list[str], list[str]]:
    if not feature_table.exists():
        raise FileNotFoundError(f"Feature table not found: {feature_table}")
    if not outcomes_path.exists():
        raise FileNotFoundError(f"Outcome table not found: {outcomes_path}")

    features = pd.read_csv(feature_table)
    outcomes = pd.read_csv(outcomes_path)
    joined = features.merge(outcomes, on=["vendor_id", "period_end"], how="inner")
    if target_column not in joined.columns:
        raise ValueError(f"Target column '{target_column}' was not found in the joined dataset.")
    feature_columns = [
        column_name
        for column_name in features.columns
        if column_name not in {"vendor_id", "period_end"}
    ]
    outcome_columns = [
        column_name
        for column_name in outcomes.columns
        if column_name not in {"vendor_id", "period_end"}
    ]
    return joined.sort_values(["period_end", "vendor_id"]).reset_index(drop=True), feature_columns, outcome_columns


def build_time_splits(data_frame: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    unique_periods = sorted(data_frame["period_end"].astype(str).unique().tolist())
    if len(unique_periods) < 4:
        raise ValueError("At least four distinct periods are required for time-based train/calibration/test split.")

    train_cutoff = max(2, int(len(unique_periods) * 0.6))
    calibration_cutoff = max(train_cutoff + 1, int(len(unique_periods) * 0.8))
    calibration_cutoff = min(calibration_cutoff, len(unique_periods) - 1)

    train_periods = set(unique_periods[:train_cutoff])
    calibration_periods = set(unique_periods[train_cutoff:calibration_cutoff])
    test_periods = set(unique_periods[calibration_cutoff:])
    if not calibration_periods:
        calibration_periods = {unique_periods[-2]}
        test_periods = {unique_periods[-1]}
        train_periods = set(unique_periods[:-2])

    train_df = data_frame[data_frame["period_end"].isin(train_periods)].copy()
    calibration_df = data_frame[data_frame["period_end"].isin(calibration_periods)].copy()
    test_df = data_frame[data_frame["period_end"].isin(test_periods)].copy()
    if train_df.empty or calibration_df.empty or test_df.empty:
        raise ValueError("Failed to create non-empty time-based splits.")
    return train_df, calibration_df, test_df


def prepare_matrices(data_frame: pd.DataFrame, target_column: str, feature_columns: list[str]) -> tuple[pd.DataFrame, pd.Series, list[str]]:
    feature_frame = data_frame[feature_columns].copy()
    numeric_frame = feature_frame.apply(pd.to_numeric, errors="coerce")
    if numeric_frame.isna().all().all():
        raise ValueError("No numeric feature columns were found for model training.")
    target = pd.to_numeric(data_frame[target_column], errors="raise").astype(int)
    return numeric_frame, target, feature_columns


def fit_imputer(x_train: pd.DataFrame, *other_frames: pd.DataFrame) -> tuple[pd.DataFrame, ...]:
    imputer = SimpleImputer(strategy="median")
    transformed_frames = [pd.DataFrame(imputer.fit_transform(x_train), columns=x_train.columns)]
    for frame in other_frames:
        transformed_frames.append(pd.DataFrame(imputer.transform(frame), columns=frame.columns))
    transformed_frames.append(pd.DataFrame([imputer.statistics_], columns=x_train.columns))
    return tuple(transformed_frames)


def _calibrate_if_possible(model: Any, x_calibration: pd.DataFrame, y_calibration: pd.Series) -> Any:
    if y_calibration.nunique() < 2:
        return model
    try:
        return CalibratedClassifierCV(model, method="sigmoid", cv="prefit").fit(x_calibration, y_calibration)
    except Exception:
        return model


def build_random_forest() -> RandomForestClassifier:
    return RandomForestClassifier(
        n_estimators=400,
        max_depth=10,
        min_samples_split=6,
        min_samples_leaf=2,
        class_weight="balanced",
        random_state=42,
    )


def build_challenger() -> tuple[Any, str]:
    if XGBClassifier is not None:
        return (
            XGBClassifier(
                n_estimators=250,
                max_depth=4,
                learning_rate=0.06,
                subsample=0.9,
                colsample_bytree=0.9,
                reg_lambda=1.0,
                objective="binary:logistic",
                eval_metric="logloss",
                random_state=42,
            ),
            "XGBoost",
        )

    return (
        HistGradientBoostingClassifier(
            learning_rate=0.06,
            max_depth=4,
            max_iter=220,
            random_state=42,
        ),
        "HistGradientBoostingFallback",
    )


def evaluate_model(model: Any, x_test: pd.DataFrame, y_test: pd.Series) -> dict[str, float]:
    probabilities = model.predict_proba(x_test)[:, 1] if hasattr(model, "predict_proba") else model.predict(x_test)
    predictions = (probabilities >= 0.5).astype(int)
    return {
        "precision": round(float(precision_score(y_test, predictions, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, predictions, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, predictions, zero_division=0)), 4),
        "pr_auc": round(float(average_precision_score(y_test, probabilities)), 4),
        "brier": round(float(brier_score_loss(y_test, probabilities)), 4),
    }


def extract_feature_importances(model: Any, x_reference: pd.DataFrame, y_reference: pd.Series) -> dict[str, float]:
    if hasattr(model, "feature_importances_"):
        raw_values = list(getattr(model, "feature_importances_"))
        return {
            feature_name: round(float(raw_value), 8)
            for feature_name, raw_value in zip(x_reference.columns, raw_values, strict=True)
        }

    if hasattr(model, "base_estimator") and hasattr(model.base_estimator, "feature_importances_"):
        raw_values = list(getattr(model.base_estimator, "feature_importances_"))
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
            scoring="average_precision",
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
            float(item[1]["metrics"]["pr_auc"]),
            float(item[1]["metrics"]["f1"]),
            float(item[1]["metrics"]["recall"]),
        ),
        reverse=True,
    )
    return ranked[0][0]


def save_artifacts(
    *,
    champion_name: str,
    result_map: dict[str, dict[str, Any]],
    feature_columns: list[str],
    feature_stats: dict[str, dict[str, float]],
    output_dir: Path,
    target_column: str,
    train_rows: int,
    calibration_rows: int,
    test_rows: int,
    periods: dict[str, list[str]],
) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    champion = result_map[champion_name]
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    model_version = f"{champion['family'].lower()}_{target_column}_{timestamp}"

    metadata = {
        "model_version": model_version,
        "model_family": champion["family"],
        "target_name": target_column,
        "threshold": 0.5,
        "positive_label": "hold",
        "negative_label": "stable",
        "feature_importances": champion["feature_importances"],
        "metrics": champion["metrics"],
        "train_rows": train_rows,
        "calibration_rows": calibration_rows,
        "test_rows": test_rows,
        "period_splits": periods,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
    registry = []
    for name, payload in result_map.items():
        registry.append(
            {
                "model_name": name,
                "model_family": payload["family"],
                "target_name": target_column,
                "is_active": name == champion_name,
                "metrics": payload["metrics"],
            }
        )

    joblib.dump(champion["model"], output_dir / "vendor_model.pkl")
    joblib.dump(feature_columns, output_dir / "features.pkl")
    (output_dir / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    (output_dir / "registry.json").write_text(json.dumps(registry, indent=2), encoding="utf-8")
    (output_dir / "feature_stats.json").write_text(json.dumps(feature_stats, indent=2), encoding="utf-8")
    (output_dir / "training_summary.json").write_text(
        json.dumps(
            {
                "champion": champion_name,
                "target_name": target_column,
                "results": {
                    name: {
                        "family": payload["family"],
                        "metrics": payload["metrics"],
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
    dataset, feature_columns, _outcome_columns = load_joined_dataset(args.feature_table, args.outcomes, args.target_column)
    train_df, calibration_df, test_df = build_time_splits(dataset)

    x_train_raw, y_train, feature_columns = prepare_matrices(train_df, args.target_column, feature_columns)
    x_cal_raw, y_calibration, _ = prepare_matrices(calibration_df, args.target_column, feature_columns)
    x_test_raw, y_test, _ = prepare_matrices(test_df, args.target_column, feature_columns)

    transformed = fit_imputer(x_train_raw, x_cal_raw, x_test_raw)
    x_train, x_calibration, x_test, imputer_stats = transformed

    feature_stats = {}
    for column_name in x_train.columns:
        feature_stats[column_name] = {
            "median": round(float(imputer_stats.iloc[0][column_name]), 8),
            "std": round(float(x_train[column_name].std() or 1.0), 8),
        }

    rf_model = build_random_forest().fit(x_train, y_train)
    rf_model = _calibrate_if_possible(rf_model, x_calibration, y_calibration)

    challenger_model, challenger_family = build_challenger()
    challenger_model.fit(x_train, y_train)
    challenger_model = _calibrate_if_possible(challenger_model, x_calibration, y_calibration)

    results = {
        "random_forest": {
            "family": "RandomForest",
            "model": rf_model,
            "metrics": evaluate_model(rf_model, x_test, y_test),
            "feature_importances": extract_feature_importances(rf_model, x_test, y_test),
        },
        "challenger": {
            "family": challenger_family,
            "model": challenger_model,
            "metrics": evaluate_model(challenger_model, x_test, y_test),
            "feature_importances": extract_feature_importances(challenger_model, x_test, y_test),
        },
    }

    champion_name = choose_champion(results)
    period_summary = {
        "train": sorted(train_df["period_end"].astype(str).unique().tolist()),
        "calibration": sorted(calibration_df["period_end"].astype(str).unique().tolist()),
        "test": sorted(test_df["period_end"].astype(str).unique().tolist()),
    }
    save_artifacts(
        champion_name=champion_name,
        result_map=results,
        feature_columns=feature_columns,
        feature_stats=feature_stats,
        output_dir=args.output_dir,
        target_column=args.target_column,
        train_rows=len(train_df),
        calibration_rows=len(calibration_df),
        test_rows=len(test_df),
        periods=period_summary,
    )

    print(json.dumps({"champion": champion_name, "results": {name: payload["metrics"] for name, payload in results.items()}}, indent=2))


if __name__ == "__main__":
    main()
