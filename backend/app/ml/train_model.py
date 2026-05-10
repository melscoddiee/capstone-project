from __future__ import annotations

import argparse
from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split


SCRIPT_DIR = Path(__file__).resolve().parent
MODEL_DIR = SCRIPT_DIR / "model"
DEFAULT_DATASET_NAME = "dummy_ml_dataset.csv"
DEFAULT_EVALUATION_NAME = "dummy_vendor_evaluation.xlsx"
DEFAULT_KPI_NAME = "dummy_vendor_kpi_score.xlsx"
TARGET_CANDIDATES = (
    "performance_label",
    "label",
    "target",
    "target_label",
    "class",
    "category",
    "grade",
    "status",
    "outcome",
)
LEAKAGE_COLUMNS = {
    "final_score",
    "total_score",
    "overall_score",
    "aggregate_score",
    "weighted_total_score",
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Train a Random Forest model for vendor performance prediction.",
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        help="Path to a prepared CSV/XLSX training dataset.",
    )
    parser.add_argument(
        "--evaluation",
        type=Path,
        help="Path to the vendor evaluation Excel file used as a fallback source.",
    )
    parser.add_argument(
        "--kpi",
        type=Path,
        help="Path to the KPI score Excel file used as a fallback source.",
    )
    parser.add_argument(
        "--target-column",
        help="Optional target column override. If omitted, the script will infer it.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=MODEL_DIR,
        help="Directory where the trained model and feature list will be stored.",
    )
    return parser.parse_args()


def find_input_file(file_name: str, explicit_path: Path | None = None) -> Path | None:
    if explicit_path is not None:
        resolved_path = explicit_path.expanduser().resolve()
        if not resolved_path.exists():
            raise FileNotFoundError(f"Input file not found: {resolved_path}")
        return resolved_path

    search_roots = [
        Path.cwd(),
        SCRIPT_DIR,
        SCRIPT_DIR.parent,
        SCRIPT_DIR.parent.parent,
        SCRIPT_DIR.parent.parent.parent,
        Path.home() / "Downloads",
    ]

    for root in search_roots:
        candidate = root / file_name
        if candidate.exists():
            return candidate.resolve()

    return None


def read_tabular_file(file_path: Path) -> pd.DataFrame:
    suffix = file_path.suffix.lower()
    if suffix == ".csv":
        return pd.read_csv(file_path)
    if suffix in {".xls", ".xlsx"}:
        return pd.read_excel(file_path)
    raise ValueError(f"Unsupported file type: {file_path.suffix}")


def build_dataset_from_excel(evaluation_path: Path, kpi_path: Path) -> pd.DataFrame:
    evaluation_df = read_tabular_file(evaluation_path)
    kpi_df = read_tabular_file(kpi_path)

    required_columns = {"evaluation_id", "checklist_id", "score"}
    missing_columns = required_columns - set(kpi_df.columns)
    if missing_columns:
        missing = ", ".join(sorted(missing_columns))
        raise ValueError(f"KPI file is missing required columns: {missing}")

    pivoted_kpis = (
        kpi_df.pivot_table(
            index="evaluation_id",
            columns="checklist_id",
            values="score",
            aggfunc="mean",
        )
        .reset_index()
    )
    pivoted_kpis.columns.name = None

    return evaluation_df.merge(pivoted_kpis, on="evaluation_id", how="inner")


def load_dataset(dataset_path: Path | None, evaluation_path: Path | None, kpi_path: Path | None) -> tuple[pd.DataFrame, Path]:
    if dataset_path is not None:
        return read_tabular_file(dataset_path), dataset_path

    if evaluation_path is not None and kpi_path is not None:
        merged_dataset = build_dataset_from_excel(evaluation_path, kpi_path)
        return merged_dataset, evaluation_path

    raise FileNotFoundError(
        "No dataset source found. Provide --dataset or both --evaluation and --kpi.",
    )


def normalize_column_name(column_name: str) -> str:
    return column_name.strip().lower().replace(" ", "_")


def infer_target_column(data_frame: pd.DataFrame, override: str | None = None) -> str:
    if override:
        if override not in data_frame.columns:
            raise ValueError(f"Target column '{override}' was not found in the dataset.")
        return override

    normalized_columns = {
        normalize_column_name(column_name): column_name for column_name in data_frame.columns
    }

    for candidate in TARGET_CANDIDATES:
        if candidate in normalized_columns:
            return normalized_columns[candidate]

    scored_candidates: list[tuple[int, str]] = []
    for column_name in data_frame.columns:
        normalized_name = normalize_column_name(column_name)
        if any(token in normalized_name for token in ("score", "id", "date", "type")):
            continue

        score = 0
        if "label" in normalized_name:
            score += 5
        if "target" in normalized_name:
            score += 5
        if "class" in normalized_name:
            score += 4
        if "category" in normalized_name:
            score += 3
        if "grade" in normalized_name:
            score += 2
        if "status" in normalized_name:
            score += 2
        if "performance" in normalized_name:
            score += 1

        unique_values = data_frame[column_name].nunique(dropna=True)
        if score and unique_values <= max(20, int(len(data_frame) * 0.2)):
            score += 1

        if score:
            scored_candidates.append((score, column_name))

    if scored_candidates:
        return max(scored_candidates, key=lambda item: item[0])[1]

    raise ValueError(
        "Unable to infer the target column automatically. Use --target-column.",
    )


def coerce_numeric_features(feature_frame: pd.DataFrame) -> pd.DataFrame:
    converted_frame = feature_frame.copy()
    for column_name in converted_frame.columns:
        if pd.api.types.is_numeric_dtype(converted_frame[column_name]):
            continue
        converted_frame[column_name] = pd.to_numeric(converted_frame[column_name], errors="coerce")

    numeric_frame = converted_frame.select_dtypes(include=["number", "bool"]).copy()
    numeric_frame = numeric_frame.dropna(axis=1, how="all")
    if numeric_frame.empty:
        raise ValueError("No numeric feature columns were found in the dataset.")

    return numeric_frame


def add_aggregate_features(feature_frame: pd.DataFrame) -> pd.DataFrame:
    enriched_frame = feature_frame.copy()
    base_features = feature_frame.copy()

    enriched_frame["total_score"] = base_features.sum(axis=1)
    enriched_frame["avg_score"] = base_features.mean(axis=1)
    enriched_frame["max_score"] = base_features.max(axis=1)
    enriched_frame["min_score"] = base_features.min(axis=1)
    enriched_frame["score_variance"] = base_features.var(axis=1)

    return enriched_frame


def generate_label(score: float, checklist_count: int) -> str:
    good_threshold = checklist_count * 4.0
    average_threshold = checklist_count * 3.0

    if score >= good_threshold:
        return "Good"
    if score >= average_threshold:
        return "Average"
    return "Poor"


def prepare_training_data(data_frame: pd.DataFrame, target_column: str) -> tuple[pd.DataFrame, pd.Series]:
    cleaned_df = data_frame.copy()
    feature_frame = cleaned_df.drop(columns=[target_column], errors="ignore")
    filtered_columns = [
        column_name
        for column_name in feature_frame.columns
        if normalize_column_name(column_name) not in LEAKAGE_COLUMNS
    ]
    feature_frame = feature_frame[filtered_columns]
    feature_frame = feature_frame.dropna(axis=1, how="all")
    feature_frame = coerce_numeric_features(feature_frame)

    filled_frame = feature_frame.copy()
    for column_name in filled_frame.columns:
        median_value = filled_frame[column_name].median()
        fill_value = 0.0 if pd.isna(median_value) else float(median_value)
        filled_frame[column_name] = filled_frame[column_name].fillna(fill_value)

    checklist_count = filled_frame.shape[1]
    filled_frame = add_aggregate_features(filled_frame)
    target_series = filled_frame["total_score"].apply(lambda score: generate_label(score, checklist_count))
    training_features = filled_frame.drop(
        columns=["total_score", "avg_score", "max_score", "min_score"],
        errors="ignore",
    )

    if target_series.nunique() < 2:
        raise ValueError("The target column must contain at least two classes.")

    return training_features, target_series


def should_stratify(target_series: pd.Series) -> bool:
    class_counts = target_series.value_counts()
    return not class_counts.empty and int(class_counts.min()) >= 2


def train_model(features: pd.DataFrame, target: pd.Series) -> tuple[RandomForestClassifier, pd.Series, pd.Series]:
    stratify_target = target if should_stratify(target) else None
    x_train, x_test, y_train, y_test = train_test_split(
        features,
        target,
        test_size=0.2,
        random_state=42,
        stratify=stratify_target,
    )

    model = RandomForestClassifier(
        n_estimators=300,
        max_depth=12,
        min_samples_split=5,
        min_samples_leaf=2,
        random_state=42,
        class_weight="balanced",
    )
    model.fit(x_train, y_train)

    predictions = model.predict(x_test)
    return model, y_test, predictions


def save_artifacts(model: RandomForestClassifier, feature_columns: list[str], output_dir: Path) -> tuple[Path, Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    model_path = output_dir / "vendor_model.pkl"
    features_path = output_dir / "features.pkl"

    joblib.dump(model, model_path)
    joblib.dump(feature_columns, features_path)

    return model_path, features_path


def main() -> None:
    args = parse_args()

    dataset_path = find_input_file(DEFAULT_DATASET_NAME, args.dataset)
    evaluation_path = find_input_file(DEFAULT_EVALUATION_NAME, args.evaluation)
    kpi_path = find_input_file(DEFAULT_KPI_NAME, args.kpi)

    data_frame, source_path = load_dataset(dataset_path, evaluation_path, kpi_path)
    target_column = infer_target_column(data_frame, args.target_column)
    features, target = prepare_training_data(data_frame, target_column)
    class_labels = target.value_counts().index.tolist()

    print("\n=== LABEL DISTRIBUTION ===")
    print(target.value_counts())
    print("=========================\n")

    model, y_test, predictions = train_model(features, target)
    accuracy = accuracy_score(y_test, predictions)
    model_path, features_path = save_artifacts(model, features.columns.tolist(), args.output_dir)

    print(f"Dataset source: {source_path}")
    print("Target source: generated from total_score")
    print(f"Training rows: {len(target) - len(y_test)}")
    print(f"Test rows: {len(y_test)}")
    print(f"Feature count: {features.shape[1]}")
    print(f"Accuracy: {accuracy:.4f}")
    print("\n=== CLASSIFICATION REPORT ===")
    print(
        classification_report(
            y_test,
            predictions,
            labels=class_labels,
            zero_division=0,
        )
    )
    print("=============================\n")
    print(f"Model saved to: {model_path}")
    print(f"Feature columns saved to: {features_path}")
    print("MODEL UPDATED!!!")

if __name__ == "__main__":
    main()
